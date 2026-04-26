import { useEffect, useState } from 'react';
import {
  Brain, Loader2, Shield, TrendingUp, TrendingDown, Calculator, Eye, Star, Check, Users, AlertCircle, Link2,
  Target, Gavel, GitBranch, FileText, Compass, ArrowUp, ArrowDown, ArrowRight as ArrowRightIcon, Database,
} from 'lucide-react';
import clsx from 'clsx';
import {
  getStockOpinion, getPeerComparison, getFinMindSummary, getFmpSummary,
  StockOpinionResult, PeerComparisonResult, FinMindSummary, USStockSummary,
} from '../../api/client';
import { ExportButtons } from './ExportButtons';
import { opinionToMarkdown } from './exportUtils';
import { useAnalysisHistory } from './useAnalysisHistory';
import { HistoryDropdown } from './HistoryDropdown';
import { useWatchlist } from './useWatchlist';
import { AnalysisSkeleton } from './AnalysisSkeleton';
import { copyShareUrl, writeStocksHash } from './stocksUrlState';

const STRENGTH_LABEL: Record<string, { text: string; color: string }> = {
  strong: { text: '強', color: 'bg-emerald-700/30 text-emerald-300 border-emerald-700' },
  medium: { text: '中', color: 'bg-amber-700/30 text-amber-300 border-amber-700' },
  weak: { text: '弱', color: 'bg-rose-700/30 text-rose-300 border-rose-700' },
};

interface StockOpinionPanelProps {
  pendingCompany?: string | null;
  pendingTicker?: string | null;
  pendingRegion?: string | null;
  onPendingConsumed?: () => void;
}

export function StockOpinionPanel({
  pendingCompany,
  pendingTicker,
  pendingRegion,
  onPendingConsumed,
}: StockOpinionPanelProps = {}) {
  const [company, setCompany] = useState('');
  const [ticker, setTicker] = useState('');
  const [region, setRegion] = useState('台股 / 美股');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StockOpinionResult | null>(null);

  const { history, save, remove, clear, updateNote } = useAnalysisHistory<StockOpinionResult>({
    key: 'stock_history_opinion',
    makeLabel: (r) => `${r.company}${r.ticker ? ` (${r.ticker})` : ''} · ${r.region}`,
  });

  const { add: addToWatchlist, has: hasInWatchlist } = useWatchlist();
  const inWatchlist = result ? hasInWatchlist(result.ticker || '', result.company) : false;

  const [peerLoading, setPeerLoading] = useState(false);
  const [peerError, setPeerError] = useState<string | null>(null);
  const [peerResult, setPeerResult] = useState<PeerComparisonResult | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const [finmindLoading, setFinmindLoading] = useState(false);
  const [finmindError, setFinmindError] = useState<string | null>(null);
  const [finmindSummary, setFinmindSummary] = useState<FinMindSummary | null>(null);

  const [fmpLoading, setFmpLoading] = useState(false);
  const [fmpError, setFmpError] = useState<string | null>(null);
  const [fmpSummary, setFmpSummary] = useState<USStockSummary | null>(null);

  // 同業比較的 peer 即時數據快照（key = peer.ticker || peer.name）
  const [peerData, setPeerData] = useState<Record<string, {
    market: 'tw' | 'us';
    price: number | null;
    pe: number | null;
    rev_yoy: number | null;
    name: string;
  }>>({});

  const handleCopyLink = async () => {
    if (!result) return;
    const ok = await copyShareUrl('opinion', {
      company: result.company,
      ticker: result.ticker || undefined,
      region: result.region,
    });
    if (ok) {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1500);
    }
  };

  const handleComparePeers = async () => {
    if (!result) return;
    setPeerError(null);
    setPeerLoading(true);
    setPeerResult(null);
    setPeerData({});
    try {
      const { result: r } = await getPeerComparison({
        company: result.company,
        ticker: result.ticker || undefined,
        region: result.region,
      });
      setPeerResult(r);

      // 並行抓每個 peer 的真實財報（best-effort，失敗不影響顯示）
      for (const p of r.peers) {
        const ticker = (p.ticker || '').trim();
        if (!ticker) continue;
        const tw = ticker.replace(/\.tw$/i, '');
        const us = ticker.replace(/\.us$/i, '').toUpperCase();
        if (/^\d{4,6}$/.test(tw)) {
          getFinMindSummary(tw)
            .then(({ summary }) => {
              const latestRev = summary.recent_revenue[0];
              setPeerData((prev) => ({
                ...prev,
                [ticker]: {
                  market: 'tw',
                  price: summary.latest_close?.close ?? null,
                  pe: null,
                  rev_yoy: latestRev?.revenue_yoy ?? null,
                  name: summary.stock_name,
                },
              }));
            })
            .catch(() => { /* skip */ });
        } else if (/^[A-Z\.\-]{1,8}$/.test(us)) {
          getFmpSummary(us)
            .then(({ summary }) => {
              const latestAnnual = summary.annual_metrics[0];
              setPeerData((prev) => ({
                ...prev,
                [ticker]: {
                  market: 'us',
                  price: summary.latest?.price ?? null,
                  pe: latestAnnual?.pe ?? null,
                  rev_yoy: null,
                  name: summary.company_name,
                },
              }));
            })
            .catch(() => { /* skip */ });
        }
      }
    } catch (err) {
      setPeerError(err instanceof Error ? err.message : '同業比較失敗');
    } finally {
      setPeerLoading(false);
    }
  };

  const runAnalysis = async (targetCompany: string, targetTicker: string, targetRegion: string) => {
    if (!targetCompany.trim()) {
      setError('請輸入公司名稱');
      return;
    }
    setError(null);
    setLoading(true);
    setResult(null);
    setPeerResult(null);
    setPeerError(null);
    setFinmindSummary(null);
    setFinmindError(null);
    setFmpSummary(null);
    setFmpError(null);

    // 並行抓真實數據：台股（4-6 位數字）→ FinMind；美股（字母）→ FMP
    const rawTicker = targetTicker.trim();
    const twTicker = rawTicker.replace(/\.tw$/i, '');
    const usTicker = rawTicker.replace(/\.us$/i, '').toUpperCase();
    if (/^\d{4,6}$/.test(twTicker)) {
      setFinmindLoading(true);
      getFinMindSummary(twTicker)
        .then(({ summary }) => setFinmindSummary(summary))
        .catch((err) => setFinmindError(err instanceof Error ? err.message : '抓取 FinMind 失敗'))
        .finally(() => setFinmindLoading(false));
    } else if (/^[A-Z\.\-]{1,8}$/.test(usTicker)) {
      setFmpLoading(true);
      getFmpSummary(usTicker)
        .then(({ summary }) => setFmpSummary(summary))
        .catch((err) => setFmpError(err instanceof Error ? err.message : '抓取 FMP 失敗'))
        .finally(() => setFmpLoading(false));
    }

    try {
      const { result: r } = await getStockOpinion({
        company: targetCompany.trim(),
        ticker: targetTicker.trim() || undefined,
        region: targetRegion,
      });
      setResult(r);
      save(r);
      writeStocksHash('opinion', {
        company: r.company,
        ticker: r.ticker || undefined,
        region: r.region,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '分析失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = () => runAnalysis(company, ticker, region);

  useEffect(() => {
    if (pendingCompany) {
      const t = pendingTicker || '';
      const reg = pendingRegion || region;
      setCompany(pendingCompany);
      setTicker(t);
      if (pendingRegion) setRegion(pendingRegion);
      runAnalysis(pendingCompany, t, reg);
      onPendingConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCompany, pendingTicker, pendingRegion]);

  return (
    <div className="space-y-4">
      <div className="bg-purple-900/10 border border-purple-900 rounded-lg p-3 text-xs text-purple-200">
        <strong className="font-semibold">⚠️ 進階模式：</strong>
        以下為 AI 對個股的<strong>主觀分析觀點</strong>，僅供研究參考。AI 不掌握即時財務資料、不具預測能力，內容可能有誤、過時或不完整。請務必自行查證財報與公開資訊後再做決策。
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
            <Brain className="w-4 h-4 text-purple-400" />
            個股分析觀點
          </h2>
          <HistoryDropdown
            history={history}
            onRestore={(e) => {
              setCompany(e.result.company);
              setTicker(e.result.ticker || '');
              setRegion(e.result.region);
              setResult(e.result);
              setError(null);
            }}
            onRemove={remove}
            onClear={clear}
            onUpdateNote={updateNote}
            accentClass="text-purple-400"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">公司名稱 *</label>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
              placeholder="例：台積電"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-purple-500"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">代碼（選填）</label>
            <input
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              placeholder="例：2330"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-purple-500"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">市場</label>
            <input
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-purple-500"
            />
          </div>
        </div>

        <button
          onClick={handleAnalyze}
          disabled={loading}
          className="mt-3 w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
          產生分析觀點
        </button>

        {error && (
          <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
            {error}
          </div>
        )}
      </div>

      {loading && !result && <AnalysisSkeleton variant="opinion" />}

      {result && (
        <div className="space-y-3">
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <div className="flex items-baseline justify-between mb-2 gap-3 flex-wrap">
              <div className="flex items-baseline gap-3">
                <h3 className="text-base font-semibold text-purple-400">{result.company}</h3>
                {result.ticker && <span className="text-xs text-gray-500 font-mono">{result.ticker}</span>}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    addToWatchlist({
                      ticker: result.ticker || '',
                      company: result.company,
                      source: 'opinion',
                    })
                  }
                  disabled={inWatchlist}
                  className={clsx(
                    'flex items-center gap-1.5 px-2.5 py-1 text-xs rounded border transition-colors',
                    inWatchlist
                      ? 'text-yellow-300 bg-yellow-900/20 border-yellow-800 cursor-default'
                      : 'text-gray-400 hover:text-yellow-300 bg-gray-800 hover:bg-yellow-900/20 border-gray-700 hover:border-yellow-800'
                  )}
                  title={inWatchlist ? '已在自選股' : '加入自選股'}
                >
                  {inWatchlist ? <Check className="w-3 h-3" /> : <Star className="w-3 h-3" />}
                  {inWatchlist ? '已收藏' : '加入自選'}
                </button>
                <ExportButtons
                  markdown={opinionToMarkdown(result)}
                  filename={`opinion-${result.company}`}
                />
                <button
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-purple-300 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
                  title="複製可分享的連結"
                >
                  <Link2 className="w-3 h-3" />
                  {shareCopied ? '已複製連結' : '複製連結'}
                </button>
              </div>
            </div>
            <h4 className="text-xs font-semibold text-gray-400 mb-1">商業模式</h4>
            <p className="text-sm text-gray-300 leading-relaxed">{result.business_model}</p>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-sky-400 mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              護城河分析
            </h4>
            <div className="space-y-1.5">
              {result.moat.map((m, i) => {
                const tag = STRENGTH_LABEL[m.strength] || STRENGTH_LABEL.medium;
                return (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    <span className={clsx('px-1.5 py-0.5 rounded border flex-shrink-0', tag.color)}>{tag.text}</span>
                    <span className="text-gray-300 font-medium">{m.factor}</span>
                    <span className="text-gray-500">— {m.note}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-emerald-900/10 border border-emerald-900 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-emerald-400 mb-2 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                看多論述（Bull Case）
              </h4>
              <p className="text-xs text-emerald-100 leading-relaxed">{result.bull_case}</p>
            </div>
            <div className="bg-rose-900/10 border border-rose-900 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-rose-400 mb-2 flex items-center gap-1.5">
                <TrendingDown className="w-3.5 h-3.5" />
                看空論述（Bear Case）
              </h4>
              <p className="text-xs text-rose-100 leading-relaxed">{result.bear_case}</p>
            </div>
          </div>

          {/* 目標價 */}
          {(result.target_price.low || result.target_price.mid || result.target_price.high) && (
            <div className="bg-gray-900 border border-amber-900/50 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-amber-400 mb-3 flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" />
                目標價區間
                <span className="text-[10px] text-gray-500 font-normal">（依 AI 估值方法 + 假設推算，需自行查證）</span>
              </h4>
              {result.current_price && (
                <div className="mb-3 px-2 py-1.5 bg-gray-800/60 border border-gray-700 rounded text-[11px] flex items-center justify-between">
                  <span className="text-gray-400">現價（即時抓）</span>
                  <span className="text-cyan-300 font-mono">
                    {result.current_price.price.toLocaleString(undefined, { maximumFractionDigits: 2 })} {result.current_price.currency}
                    <span className="text-gray-500 ml-1.5">{result.current_price.as_of}</span>
                  </span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2 mb-2">
                <div className="bg-rose-900/20 border border-rose-900 rounded p-2 text-center">
                  <div className="text-[10px] text-rose-400 mb-1">悲觀</div>
                  <div className="text-lg font-bold text-rose-200 tabular-nums">{result.target_price.low ?? '—'}</div>
                </div>
                <div className="bg-amber-900/20 border border-amber-800 rounded p-2 text-center">
                  <div className="text-[10px] text-amber-400 mb-1">基本</div>
                  <div className="text-lg font-bold text-amber-200 tabular-nums">{result.target_price.mid ?? '—'}</div>
                </div>
                <div className="bg-emerald-900/20 border border-emerald-900 rounded p-2 text-center">
                  <div className="text-[10px] text-emerald-400 mb-1">樂觀</div>
                  <div className="text-lg font-bold text-emerald-200 tabular-nums">{result.target_price.high ?? '—'}</div>
                </div>
              </div>
              <div className="text-[11px] text-gray-400">{result.target_price.basis}</div>
            </div>
          )}

          {/* 買賣評等 */}
          {result.rating.note && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-sky-400 mb-2 flex items-center gap-1.5">
                <Gavel className="w-3.5 h-3.5" />
                買賣評等
              </h4>
              <div className="flex items-center gap-3 flex-wrap">
                <span className={clsx(
                  'px-3 py-1 text-sm font-bold rounded',
                  result.rating.call === 'buy' && 'bg-emerald-700/40 text-emerald-200 border border-emerald-700',
                  result.rating.call === 'hold' && 'bg-amber-700/40 text-amber-200 border border-amber-700',
                  result.rating.call === 'sell' && 'bg-rose-700/40 text-rose-200 border border-rose-700',
                )}>
                  {result.rating.call === 'buy' ? '買進' : result.rating.call === 'sell' ? '賣出' : '中性'}
                </span>
                <span className="text-xs text-gray-400">
                  信心度：<span className={clsx(
                    'font-semibold',
                    result.rating.confidence === 'high' && 'text-emerald-300',
                    result.rating.confidence === 'medium' && 'text-amber-300',
                    result.rating.confidence === 'low' && 'text-gray-300',
                  )}>{result.rating.confidence === 'high' ? '高' : result.rating.confidence === 'low' ? '低' : '中'}</span>
                </span>
                <span className="text-xs text-gray-500">· {result.rating.horizon}</span>
              </div>
              <p className="text-xs text-gray-300 mt-2">{result.rating.note}</p>
            </div>
          )}

          {/* 報酬情境 */}
          {result.return_scenarios.assumption && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-purple-400 mb-2 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" />
                預期報酬情境
                <span className="text-[10px] text-gray-500 font-normal">（情境推算，非保證）</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2">
                <div className="bg-rose-900/15 border border-rose-900/60 rounded p-2">
                  <div className="text-[10px] text-rose-400 mb-1">悲觀情境</div>
                  <div className="text-xs text-rose-100">{result.return_scenarios.bear}</div>
                </div>
                <div className="bg-amber-900/15 border border-amber-900/60 rounded p-2">
                  <div className="text-[10px] text-amber-400 mb-1">基本情境</div>
                  <div className="text-xs text-amber-100">{result.return_scenarios.base}</div>
                </div>
                <div className="bg-emerald-900/15 border border-emerald-900/60 rounded p-2">
                  <div className="text-[10px] text-emerald-400 mb-1">樂觀情境</div>
                  <div className="text-xs text-emerald-100">{result.return_scenarios.bull}</div>
                </div>
              </div>
              <div className="text-[11px] text-gray-400">
                <span className="text-purple-400">三情境差別：</span>
                {result.return_scenarios.assumption}
              </div>
            </div>
          )}

          {/* FinMind 真實數據（台股 only）*/}
          {(finmindLoading || finmindSummary || finmindError) && (
            <div className="bg-emerald-900/10 border border-emerald-800/50 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <Database className="w-3.5 h-3.5 text-emerald-400" />
                <h4 className="text-xs font-semibold text-emerald-300">FinMind 真實數據</h4>
                <span className="text-[10px] text-emerald-500/70 px-1.5 py-0.5 bg-emerald-900/30 border border-emerald-900 rounded">
                  即時 · 非 AI 記憶
                </span>
                {finmindLoading && <Loader2 className="w-3 h-3 animate-spin text-emerald-400" />}
              </div>

              {finmindError && (
                <div className="text-[11px] text-rose-300">
                  抓取失敗：{finmindError}
                </div>
              )}

              {finmindSummary && (
                <div className="space-y-3">
                  <div className="flex items-baseline gap-3 flex-wrap text-xs">
                    <span className="font-mono text-emerald-300">{finmindSummary.stock_id}</span>
                    <span className="text-gray-200 font-semibold">{finmindSummary.stock_name}</span>
                    <span className="text-gray-500">{finmindSummary.industry_category}</span>
                    {finmindSummary.latest_close && (
                      <span className="ml-auto text-gray-300">
                        最新收盤：
                        <span className="font-mono text-emerald-200 font-bold ml-1">
                          {finmindSummary.latest_close.close}
                        </span>
                        <span className="text-[10px] text-gray-500 ml-1">
                          ({finmindSummary.latest_close.date})
                        </span>
                      </span>
                    )}
                  </div>

                  {finmindSummary.recent_revenue.length > 0 && (
                    <div>
                      <div className="text-[11px] text-emerald-400 mb-1.5">近 12 個月營收（YoY 成長）</div>
                      <div className="overflow-x-auto">
                        <table className="text-[11px] w-full">
                          <thead>
                            <tr className="text-gray-500 border-b border-gray-800">
                              <th className="text-left py-1 pr-3">月份</th>
                              <th className="text-right py-1 pr-3">營收（億）</th>
                              <th className="text-right py-1">YoY</th>
                            </tr>
                          </thead>
                          <tbody>
                            {finmindSummary.recent_revenue.map((r, i) => (
                              <tr key={i} className="border-b border-gray-900/50 last:border-0">
                                <td className="py-1 pr-3 text-gray-400 font-mono">{r.date.slice(0, 7)}</td>
                                <td className="py-1 pr-3 text-right font-mono text-gray-200">
                                  {(r.revenue / 1e8).toFixed(1)}
                                </td>
                                <td className={clsx(
                                  'py-1 text-right font-mono',
                                  r.revenue_yoy === null ? 'text-gray-600' :
                                  r.revenue_yoy > 0 ? 'text-emerald-300' : 'text-rose-300'
                                )}>
                                  {r.revenue_yoy === null ? '—' : `${r.revenue_yoy > 0 ? '+' : ''}${r.revenue_yoy.toFixed(1)}%`}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {finmindSummary.key_financials.length > 0 && (
                    <div>
                      <div className="text-[11px] text-emerald-400 mb-1.5">季度財報關鍵數字</div>
                      <div className="overflow-x-auto">
                        <table className="text-[11px] w-full">
                          <thead>
                            <tr className="text-gray-500 border-b border-gray-800">
                              <th className="text-left py-1 pr-3">期別</th>
                              <th className="text-right py-1 pr-3">EPS</th>
                              <th className="text-right py-1 pr-3">營收（億）</th>
                              <th className="text-right py-1 pr-3">毛利（億）</th>
                              <th className="text-right py-1">稅後淨利（億）</th>
                            </tr>
                          </thead>
                          <tbody>
                            {finmindSummary.key_financials.map((f, i) => (
                              <tr key={i} className="border-b border-gray-900/50 last:border-0">
                                <td className="py-1 pr-3 text-gray-400 font-mono">{f.period}</td>
                                <td className="py-1 pr-3 text-right font-mono text-cyan-300">
                                  {f.items.EPS !== undefined ? f.items.EPS.toFixed(2) : '—'}
                                </td>
                                <td className="py-1 pr-3 text-right font-mono text-gray-200">
                                  {f.items.Revenue !== undefined ? (f.items.Revenue / 1e8).toFixed(0) : '—'}
                                </td>
                                <td className="py-1 pr-3 text-right font-mono text-gray-300">
                                  {f.items.GrossProfit !== undefined ? (f.items.GrossProfit / 1e8).toFixed(0) : '—'}
                                </td>
                                <td className="py-1 text-right font-mono text-emerald-200">
                                  {f.items.IncomeAfterTaxes !== undefined ? (f.items.IncomeAfterTaxes / 1e8).toFixed(0) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="text-[10px] text-emerald-500/60 pt-1 border-t border-emerald-900/40">
                    資料來源：FinMind · 抓取時間 {new Date(finmindSummary.fetched_at).toLocaleString('zh-TW')}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FMP 美股真實數據 */}
          {(fmpLoading || fmpSummary || fmpError) && (
            <div className="bg-blue-900/10 border border-blue-800/50 rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <Database className="w-3.5 h-3.5 text-blue-400" />
                <h4 className="text-xs font-semibold text-blue-300">FMP 美股真實數據</h4>
                <span className="text-[10px] text-blue-500/70 px-1.5 py-0.5 bg-blue-900/30 border border-blue-900 rounded">
                  即時 · 非 AI 記憶
                </span>
                {fmpLoading && <Loader2 className="w-3 h-3 animate-spin text-blue-400" />}
              </div>

              {fmpError && (
                <div className="text-[11px] text-rose-300">抓取失敗：{fmpError}</div>
              )}

              {fmpSummary && (
                <div className="space-y-3">
                  <div className="flex items-baseline gap-3 flex-wrap text-xs">
                    <span className="font-mono text-blue-300">{fmpSummary.symbol}</span>
                    <span className="text-gray-200 font-semibold">{fmpSummary.company_name}</span>
                    <span className="text-gray-500">{fmpSummary.exchange} · {fmpSummary.sector}</span>
                    {fmpSummary.latest && (
                      <div className="ml-auto flex items-baseline gap-2">
                        <span className="font-mono text-blue-200 font-bold">${fmpSummary.latest.price.toFixed(2)}</span>
                        <span className={clsx(
                          'text-[10px] font-mono',
                          fmpSummary.latest.change_pct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        )}>
                          {fmpSummary.latest.change_pct >= 0 ? '+' : ''}{fmpSummary.latest.change_pct.toFixed(2)}%
                        </span>
                      </div>
                    )}
                  </div>

                  {fmpSummary.latest && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div className="bg-gray-800/50 rounded p-2">
                        <div className="text-gray-500">52W 高低</div>
                        <div className="font-mono text-gray-200">${fmpSummary.latest.year_low.toFixed(2)} ~ ${fmpSummary.latest.year_high.toFixed(2)}</div>
                      </div>
                      <div className="bg-gray-800/50 rounded p-2">
                        <div className="text-gray-500">市值</div>
                        <div className="font-mono text-gray-200">${(fmpSummary.latest.market_cap / 1e9).toFixed(1)}B</div>
                      </div>
                      <div className="bg-gray-800/50 rounded p-2">
                        <div className="text-gray-500">50 日均線</div>
                        <div className="font-mono text-gray-200">${fmpSummary.latest.avg_50.toFixed(2)}</div>
                      </div>
                      <div className="bg-gray-800/50 rounded p-2">
                        <div className="text-gray-500">200 日均線</div>
                        <div className="font-mono text-gray-200">${fmpSummary.latest.avg_200.toFixed(2)}</div>
                      </div>
                    </div>
                  )}

                  {fmpSummary.quarterly_income.length > 0 && (
                    <div>
                      <div className="text-[11px] text-blue-400 mb-1.5">近 5 季財報（單位 百萬美元）</div>
                      <div className="overflow-x-auto">
                        <table className="text-[11px] w-full">
                          <thead>
                            <tr className="text-gray-500 border-b border-gray-800">
                              <th className="text-left py-1 pr-3">期別</th>
                              <th className="text-right py-1 pr-3">EPS</th>
                              <th className="text-right py-1 pr-3">營收</th>
                              <th className="text-right py-1 pr-3">毛利</th>
                              <th className="text-right py-1">淨利</th>
                            </tr>
                          </thead>
                          <tbody>
                            {fmpSummary.quarterly_income.map((q, i) => (
                              <tr key={i} className="border-b border-gray-900/50 last:border-0">
                                <td className="py-1 pr-3 text-gray-400 font-mono">{q.period}</td>
                                <td className="py-1 pr-3 text-right font-mono text-cyan-300">{q.eps?.toFixed(2) || '—'}</td>
                                <td className="py-1 pr-3 text-right font-mono text-gray-200">{(q.revenue / 1e6).toFixed(0)}</td>
                                <td className="py-1 pr-3 text-right font-mono text-gray-300">{(q.gross_profit / 1e6).toFixed(0)}</td>
                                <td className="py-1 text-right font-mono text-blue-200">{(q.net_income / 1e6).toFixed(0)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {fmpSummary.annual_metrics.length > 0 && (
                    <div>
                      <div className="text-[11px] text-blue-400 mb-1.5">年度估值與獲利能力</div>
                      <div className="overflow-x-auto">
                        <table className="text-[11px] w-full">
                          <thead>
                            <tr className="text-gray-500 border-b border-gray-800">
                              <th className="text-left py-1 pr-3">FY</th>
                              <th className="text-right py-1 pr-3">P/E</th>
                              <th className="text-right py-1 pr-3">ROE</th>
                              <th className="text-right py-1 pr-3">毛利率</th>
                              <th className="text-right py-1 pr-3">淨利率</th>
                              <th className="text-right py-1">D/E</th>
                            </tr>
                          </thead>
                          <tbody>
                            {fmpSummary.annual_metrics.map((a, i) => (
                              <tr key={i} className="border-b border-gray-900/50 last:border-0">
                                <td className="py-1 pr-3 text-gray-400 font-mono">{a.fiscal_year}</td>
                                <td className="py-1 pr-3 text-right font-mono text-amber-300">{a.pe ? a.pe.toFixed(1) : '—'}</td>
                                <td className="py-1 pr-3 text-right font-mono text-emerald-300">{a.roe !== null ? `${(a.roe * 100).toFixed(1)}%` : '—'}</td>
                                <td className="py-1 pr-3 text-right font-mono text-gray-300">{a.gross_margin !== null ? `${(a.gross_margin * 100).toFixed(1)}%` : '—'}</td>
                                <td className="py-1 pr-3 text-right font-mono text-gray-300">{a.net_margin !== null ? `${(a.net_margin * 100).toFixed(1)}%` : '—'}</td>
                                <td className="py-1 text-right font-mono text-gray-300">{a.debt_to_equity !== null ? a.debt_to_equity.toFixed(2) : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="text-[10px] text-blue-500/60 pt-1 border-t border-blue-900/40">
                    資料來源：Financial Modeling Prep · 抓取時間 {new Date(fmpSummary.fetched_at).toLocaleString('zh-TW')}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 財報摘要（AI 記憶值）*/}
          {result.financial_summary.length > 0 && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-cyan-400 mb-2 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                AI 記憶版財報
                <span className="text-[10px] text-gray-500 font-normal">
                  （訓練截止記憶值，{finmindSummary ? '上方 FinMind 才是即時' : '請以最新財報為準'}）
                </span>
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-gray-500 border-b border-gray-800">
                      <th className="text-left py-1.5 pr-3 font-medium">項目</th>
                      <th className="text-right py-1.5 pr-3 font-medium">數值</th>
                      <th className="text-left py-1.5 pr-3 font-medium">期別</th>
                      <th className="text-left py-1.5 font-medium">註記</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.financial_summary.map((f, i) => (
                      <tr key={i} className="border-b border-gray-800/50 last:border-0">
                        <td className="py-1.5 pr-3 text-gray-300">{f.item}</td>
                        <td className="py-1.5 pr-3 text-right font-mono text-cyan-300">{f.value}</td>
                        <td className="py-1.5 pr-3 text-gray-500">{f.period}</td>
                        <td className="py-1.5 text-gray-500 text-[11px]">{f.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 走勢方向 */}
          {result.market_direction.reasoning && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-fuchsia-400 mb-2 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5" />
                走勢方向觀察
                <span className="text-[10px] text-gray-500 font-normal">（基於催化劑/風險判斷，非價格預測）</span>
              </h4>
              <div className="flex items-center gap-3 mb-2 flex-wrap">
                <span className={clsx(
                  'flex items-center gap-1 px-3 py-1 text-sm font-bold rounded',
                  result.market_direction.direction === 'up' && 'bg-emerald-700/40 text-emerald-200 border border-emerald-700',
                  result.market_direction.direction === 'sideways' && 'bg-gray-700/40 text-gray-200 border border-gray-700',
                  result.market_direction.direction === 'down' && 'bg-rose-700/40 text-rose-200 border border-rose-700',
                )}>
                  {result.market_direction.direction === 'up' && <ArrowUp className="w-4 h-4" />}
                  {result.market_direction.direction === 'sideways' && <ArrowRightIcon className="w-4 h-4" />}
                  {result.market_direction.direction === 'down' && <ArrowDown className="w-4 h-4" />}
                  {result.market_direction.direction === 'up' ? '偏多' : result.market_direction.direction === 'down' ? '偏空' : '盤整'}
                </span>
                <span className="text-xs text-gray-400">
                  信心度：<span className={clsx(
                    'font-semibold',
                    result.market_direction.confidence === 'high' && 'text-emerald-300',
                    result.market_direction.confidence === 'medium' && 'text-amber-300',
                    result.market_direction.confidence === 'low' && 'text-gray-300',
                  )}>{result.market_direction.confidence === 'high' ? '高' : result.market_direction.confidence === 'low' ? '低' : '中'}</span>
                </span>
                <span className="text-xs text-gray-500">· {result.market_direction.horizon}</span>
              </div>
              <p className="text-xs text-gray-300">{result.market_direction.reasoning}</p>
            </div>
          )}

          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-amber-400 mb-2 flex items-center gap-1.5">
              <Calculator className="w-3.5 h-3.5" />
              估值方法論
            </h4>
            <p className="text-sm text-gray-300 leading-relaxed">{result.valuation_framework}</p>
          </div>

          {result.data_freshness_note && (
            <div className="bg-gray-800/40 border border-gray-700 rounded-lg p-3 text-[11px] text-gray-400 leading-relaxed">
              <strong className="text-gray-300">資料新鮮度：</strong>
              {result.data_freshness_note}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-gray-400 mb-2">財報重點檢視</h4>
              <ul className="space-y-1">
                {result.financial_focus.map((f, i) => (
                  <li key={i} className="text-xs text-gray-300 flex gap-2">
                    <span className="text-gray-600 flex-shrink-0">▸</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-gray-400 mb-2 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                追蹤指標
              </h4>
              <ul className="space-y-1">
                {result.watch_indicators.map((w, i) => (
                  <li key={i} className="text-xs text-gray-300 flex gap-2">
                    <span className="text-gray-600 flex-shrink-0">▸</span>
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-fuchsia-400" />
                <h4 className="text-xs font-semibold text-fuchsia-400">同業比較</h4>
                <span className="text-[11px] text-gray-500">了解這家公司在同業中的相對位置</span>
              </div>
              {!peerResult && (
                <button
                  onClick={handleComparePeers}
                  disabled={peerLoading}
                  className="flex items-center gap-1.5 px-3 py-1 text-xs text-white bg-fuchsia-700 hover:bg-fuchsia-600 disabled:bg-gray-700 disabled:cursor-not-allowed rounded transition-colors"
                >
                  {peerLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Users className="w-3 h-3" />}
                  產生同業比較
                </button>
              )}
              {peerResult && (
                <button
                  onClick={handleComparePeers}
                  disabled={peerLoading}
                  className="text-[11px] text-fuchsia-400 hover:text-fuchsia-300"
                >
                  {peerLoading ? '更新中...' : '重新生成'}
                </button>
              )}
            </div>

            {peerError && (
              <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
                {peerError}
              </div>
            )}

            {peerLoading && !peerResult && (
              <div className="mt-3">
                <AnalysisSkeleton variant="peer" />
              </div>
            )}

            {peerResult && (
              <div className="mt-3 space-y-3">
                <div>
                  <div className="text-[11px] text-gray-500 mb-1.5">同業（{peerResult.peers.length}）</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {peerResult.peers.map((p, i) => {
                      const peerInWatchlist = hasInWatchlist(p.ticker || '', p.name);
                      const realData = p.ticker ? peerData[p.ticker] : null;
                      return (
                        <div key={i} className="bg-gray-800/60 border border-gray-700 rounded p-2.5">
                          <div className="flex items-baseline gap-2 mb-1 flex-wrap">
                            <span className="text-sm font-semibold text-fuchsia-300">{p.name}</span>
                            {p.ticker && <span className="font-mono text-[10px] text-gray-500">{p.ticker}</span>}
                            {realData && (
                              <span className={clsx(
                                'flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded border',
                                realData.market === 'tw'
                                  ? 'bg-emerald-900/30 text-emerald-300 border-emerald-900'
                                  : 'bg-blue-900/30 text-blue-300 border-blue-900'
                              )}>
                                <Database className="w-2.5 h-2.5" />
                                {realData.market === 'tw' ? 'FinMind' : 'FMP'}
                              </span>
                            )}
                            <div className="ml-auto flex items-center gap-1">
                              <button
                                onClick={() =>
                                  addToWatchlist({
                                    ticker: p.ticker || '',
                                    company: p.name,
                                    source: 'opinion',
                                  })
                                }
                                disabled={peerInWatchlist}
                                title={peerInWatchlist ? '已在自選股' : '加入自選股'}
                                className={clsx(
                                  'p-1 rounded transition-colors',
                                  peerInWatchlist
                                    ? 'text-yellow-400 cursor-default'
                                    : 'text-gray-500 hover:text-yellow-300 hover:bg-yellow-900/20'
                                )}
                              >
                                <Star className={clsx('w-3 h-3', peerInWatchlist && 'fill-current')} />
                              </button>
                              <button
                                onClick={() => runAnalysis(p.name, p.ticker || '', region)}
                                disabled={loading}
                                title="改分析這家為主體"
                                className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-fuchsia-300 hover:text-fuchsia-200 bg-fuchsia-900/20 hover:bg-fuchsia-900/40 rounded border border-fuchsia-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                              >
                                <Brain className="w-3 h-3" />
                                改分析這家
                              </button>
                            </div>
                          </div>
                          {realData && (
                            <div className="flex items-center gap-3 mb-2 text-[11px] flex-wrap">
                              {realData.price !== null && (
                                <span className="font-mono text-gray-200">
                                  {realData.market === 'us' ? '$' : ''}{realData.price.toFixed(realData.market === 'us' ? 2 : 0)}
                                </span>
                              )}
                              {realData.market === 'tw' && realData.rev_yoy !== null && (
                                <span className={clsx(
                                  'font-mono',
                                  realData.rev_yoy >= 0 ? 'text-emerald-300' : 'text-rose-300'
                                )}>
                                  最新月營收 YoY {realData.rev_yoy >= 0 ? '+' : ''}{realData.rev_yoy.toFixed(1)}%
                                </span>
                              )}
                              {realData.market === 'us' && realData.pe !== null && (
                                <span className="font-mono text-amber-300">
                                  P/E {realData.pe.toFixed(1)}
                                </span>
                              )}
                            </div>
                          )}
                          <div className="text-[11px] text-gray-300 mb-1">
                            <span className="text-emerald-400">可比：</span>{p.similarity}
                          </div>
                          <div className="text-[11px] text-gray-300">
                            <span className="text-amber-400">差異：</span>{p.differentiation}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-gray-500 mb-1.5">比較維度</div>
                  <div className="space-y-1.5">
                    {peerResult.dimensions.map((d, i) => (
                      <div key={i} className="bg-gray-800/40 border border-gray-700 rounded p-2.5">
                        <div className="flex items-baseline gap-2 mb-1 flex-wrap">
                          <span className="text-xs font-semibold text-sky-300">{d.dimension}</span>
                          <span className="text-[10px] text-gray-500">— {d.why_matters}</span>
                        </div>
                        <div className="text-xs text-gray-300 leading-relaxed">{d.relative_view}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-fuchsia-900/10 border border-fuchsia-900 rounded p-3">
                  <div className="text-[11px] font-semibold text-fuchsia-300 mb-1">綜合相對觀察</div>
                  <p className="text-xs text-fuchsia-100 leading-relaxed">{peerResult.takeaway}</p>
                </div>

                {peerResult.caveats.length > 0 && (
                  <div className="text-[11px] text-gray-500">
                    <div className="flex items-center gap-1.5 mb-1">
                      <AlertCircle className="w-3 h-3" />
                      <span className="font-semibold">分析限制：</span>
                    </div>
                    <ul className="space-y-0.5 ml-4 list-disc">
                      {peerResult.caveats.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

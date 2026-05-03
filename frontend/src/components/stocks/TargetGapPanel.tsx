import { Fragment, useState } from 'react';
import { Target, Loader2, Newspaper, Sparkles, ExternalLink, TrendingUp, TrendingDown } from 'lucide-react';
import clsx from 'clsx';
import {
  fetchComprehensive,
  fetchNewsSummary,
  fetchUniverseTickers,
  ComprehensiveRow,
  NewsSummary,
  NewsItem,
} from '../../api/client';
import { useWatchlist } from './useWatchlist';

// 預設：使用者實際倉位 + 幾檔權值
const DEFAULT_TICKERS = '2454 2455 3105 3443 2330 2317 6669 8112';

const VERDICT_LABEL: Record<ComprehensiveRow['verdict'], { text: string; color: string; emoji: string }> = {
  strong_buy: { text: '強多', color: 'bg-emerald-700 text-emerald-50', emoji: '🟢' },
  buy: { text: '偏多', color: 'bg-emerald-900/60 text-emerald-200 border border-emerald-700', emoji: '🟢' },
  neutral: { text: '中性', color: 'bg-gray-800 text-gray-300 border border-gray-700', emoji: '🟡' },
  sell: { text: '偏空', color: 'bg-rose-900/60 text-rose-200 border border-rose-700', emoji: '🔴' },
  strong_sell: { text: '警示', color: 'bg-rose-700 text-rose-50', emoji: '🔴' },
  no_data: { text: '資料不足', color: 'bg-gray-800 text-gray-500 border border-gray-700', emoji: '—' },
};

export function TargetGapPanel() {
  const [tickersText, setTickersText] = useState(DEFAULT_TICKERS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ComprehensiveRow[]>([]);
  const [meta, setMeta] = useState<{
    count: number;
    strong_buy: number;
    buy: number;
    neutral: number;
    sell: number;
    strong_sell: number;
  } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [groupByIndustry, setGroupByIndustry] = useState(false);
  const [filterVerdict, setFilterVerdict] = useState<'all' | 'bullish' | 'bearish'>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [summaries, setSummaries] = useState<Record<string, {
    loading: boolean;
    summary: NewsSummary | null;
    articles: NewsItem[];
    error?: string;
  }>>({});
  const { items: watchlistItems } = useWatchlist();

  const handleScan = async () => {
    setError(null);
    setLoading(true);
    setRows([]);
    setMeta(null);
    setSummaries({});
    setExpanded({});
    setProgress(null);
    try {
      const tickers = tickersText.split(/[\s,，]+/).map((s) => s.trim()).filter(Boolean);
      if (tickers.length === 0) {
        setError('請輸入至少一個 ticker');
        setLoading(false);
        return;
      }
      // 大於 100 檔分批
      const chunkSize = 100;
      const allRows: ComprehensiveRow[] = [];
      const counts = { strong_buy: 0, buy: 0, neutral: 0, sell: 0, strong_sell: 0, count: 0 };
      for (let i = 0; i < tickers.length; i += chunkSize) {
        setProgress({ done: i, total: tickers.length });
        const chunk = tickers.slice(i, i + chunkSize);
        const r = await fetchComprehensive(chunk);
        allRows.push(...r.rows);
        counts.count += r.count;
        counts.strong_buy += r.strong_buy;
        counts.buy += r.buy;
        counts.neutral += r.neutral;
        counts.sell += r.sell;
        counts.strong_sell += r.strong_sell;
      }
      allRows.sort((a, b) => b.composite - a.composite);
      setRows(allRows);
      setMeta(counts);
    } catch (e) {
      setError(e instanceof Error ? e.message : '掃描失敗');
    } finally {
      setLoading(false);
      setProgress(null);
    }
  };

  const toggleExpand = (ticker: string) => {
    setExpanded((p) => ({ ...p, [ticker]: !p[ticker] }));
    if (!summaries[ticker]) loadSummary(ticker);
  };

  const loadSummary = async (ticker: string) => {
    setSummaries((p) => ({ ...p, [ticker]: { loading: true, summary: null, articles: [] } }));
    try {
      const r = await fetchNewsSummary(ticker, 12);
      setSummaries((p) => ({ ...p, [ticker]: { loading: false, summary: r.summary, articles: r.articles } }));
    } catch (e) {
      setSummaries((p) => ({
        ...p,
        [ticker]: { loading: false, summary: null, articles: [], error: e instanceof Error ? e.message : '摘要失敗' },
      }));
    }
  };

  const loadAllFutures = async () => {
    try {
      const tickers = await fetchUniverseTickers('tw_all');
      setTickersText(tickers.join(' '));
    } catch (e) {
      setError(e instanceof Error ? e.message : '載入失敗');
    }
  };

  const loadWatchlist = () => {
    const tickers = watchlistItems
      .map((i) => i.ticker || '')
      .filter((t) => /^\d{4,6}$/.test(t));
    if (tickers.length === 0) {
      setError('自選股是空的或沒有台股代碼');
      return;
    }
    setTickersText(tickers.join(' '));
  };

  // 依評等 filter
  const filteredRows = rows.filter((r) => {
    if (filterVerdict === 'bullish') return r.verdict === 'strong_buy' || r.verdict === 'buy';
    if (filterVerdict === 'bearish') return r.verdict === 'strong_sell' || r.verdict === 'sell';
    return true;
  });

  // 依產業分組
  const groupedRows = (() => {
    if (!groupByIndustry) return null;
    const map = new Map<string, ComprehensiveRow[]>();
    for (const r of filteredRows) {
      const key = r.industry || '其他 / 未分類';
      const arr = map.get(key) || [];
      arr.push(r);
      map.set(key, arr);
    }
    return Array.from(map.entries())
      .map(([industry, items]) => ({
        industry,
        items,
        avgScore: items.reduce((s, r) => s + r.composite, 0) / items.length,
        bullishCount: items.filter((r) => r.verdict === 'strong_buy' || r.verdict === 'buy').length,
        bearishCount: items.filter((r) => r.verdict === 'strong_sell' || r.verdict === 'sell').length,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);
  })();

  const fmt = (n: number | null, d = 1) => (n === null || n === undefined ? '—' : n.toFixed(d));
  const fmtPct = (n: number | null, withSign = true) =>
    n === null ? '—' : (withSign && n >= 0 ? '+' : '') + n.toFixed(1) + '%';
  const colorPct = (n: number | null, threshold = 0) => {
    if (n === null) return 'text-gray-500';
    if (n > threshold + 10) return 'text-emerald-300 font-bold';
    if (n > threshold) return 'text-emerald-400';
    if (n < threshold - 10) return 'text-rose-300 font-bold';
    if (n < threshold) return 'text-rose-400';
    return 'text-gray-300';
  };

  const renderRow = (r: ComprehensiveRow) => {
    const isOpen = expanded[r.ticker];
    const sum = summaries[r.ticker];
    const v = VERDICT_LABEL[r.verdict];
    return (
      <Fragment key={r.ticker}>
        <tr
          onClick={() => toggleExpand(r.ticker)}
          className={clsx(
            'border-t border-gray-800 text-gray-300 hover:bg-gray-800/50 cursor-pointer transition-colors',
            r.verdict === 'no_data' && 'opacity-50',
            r.verdict === 'strong_sell' && 'bg-rose-950/30',
            r.verdict === 'strong_buy' && 'bg-emerald-950/30',
            isOpen && '!bg-cyan-950/40'
          )}
        >
          <td className={clsx('px-2 py-2 font-mono text-cyan-300 sticky left-0 z-10',
            r.verdict === 'no_data' ? 'bg-gray-900' :
            r.verdict === 'strong_sell' ? 'bg-rose-950/95' :
            r.verdict === 'strong_buy' ? 'bg-emerald-950/95' :
            isOpen ? 'bg-cyan-950/95' : 'bg-gray-900'
          )}>{r.ticker}</td>
          <td className="px-2 py-2 text-gray-200">{r.name || '—'}</td>
          <td className="px-2 py-2 text-center">
            <span className={clsx('inline-block px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap', v.color)}>
              {v.emoji} {v.text}
            </span>
          </td>
          <td className={clsx('px-2 py-2 text-right font-mono font-bold',
            r.composite > 20 ? 'text-emerald-300' :
            r.composite > 5 ? 'text-emerald-400' :
            r.composite > -5 ? 'text-gray-300' :
            r.composite > -20 ? 'text-rose-400' : 'text-rose-300'
          )}>
            {r.composite >= 0 ? '+' : ''}{r.composite.toFixed(1)}
          </td>
          <td className="px-2 py-2 text-right font-mono">{fmt(r.current_price, 2)}</td>
          <td className={clsx('px-2 py-2 text-right font-mono',
            r.target_estimated ? 'text-blue-400 italic' : 'text-amber-300'
          )} title={r.target_estimated ? '無分析師覆蓋，依爆發力或 YouTube 共識自行推估' : ''}>
            {fmt(r.target_mean, 2)}
            {r.target_estimated && <span className="text-[9px] text-blue-500 ml-0.5">預</span>}
          </td>
          <td className={clsx('px-2 py-2 text-right font-mono',
            r.gap_estimated ? 'text-blue-400 italic' : colorPct(r.gap_pct)
          )} title={r.gap_estimated ? '依推估目標價計算（不是真分析師共識）' : ''}>
            {fmtPct(r.gap_pct)}
            {r.gap_estimated ? (
              <span className="text-[9px] text-blue-500 ml-0.5">預</span>
            ) : r.analyst_count !== null ? (
              <span className="text-[9px] text-gray-500 ml-0.5">/{r.analyst_count}</span>
            ) : null}
          </td>
          <td className={clsx('px-2 py-2 text-right font-mono', colorPct(r.forecast_pct))}>
            {fmtPct(r.forecast_pct)}
          </td>
          <td className={clsx('px-2 py-2 text-right font-mono', colorPct(r.revenue_yoy_3m))}>
            {fmtPct(r.revenue_yoy_3m)}
          </td>
          <td className={clsx('px-2 py-2 text-right font-mono',
            r.return_3m === null ? 'text-gray-500' :
            r.return_3m > 80 ? 'text-rose-300 font-bold' :
            r.return_3m > 20 ? 'text-emerald-400' :
            r.return_3m < -10 ? 'text-rose-400' : 'text-gray-300'
          )}>
            {fmtPct(r.return_3m)}
          </td>
          <td className={clsx('px-2 py-2 text-right font-mono',
            r.rsi_14 === null ? 'text-gray-500' :
            r.rsi_14 < 30 ? 'text-emerald-300 font-bold' :
            r.rsi_14 > 70 ? 'text-rose-400' : 'text-gray-300'
          )}>
            {r.rsi_14 !== null ? r.rsi_14.toFixed(0) : '—'}
          </td>
          <td className="px-2 py-2 text-right font-mono text-[11px]">
            {r.ptt_mentions && r.ptt_mentions > 0 ? (
              <span className="text-orange-300">{r.ptt_mentions}</span>
            ) : (
              <span className="text-gray-600">—</span>
            )}
            {r.ptt_push_sum !== undefined && r.ptt_push_sum !== 0 && (
              <span className={clsx('text-[9px] ml-1',
                r.ptt_push_sum > 0 ? 'text-emerald-400' : 'text-rose-400'
              )}>
                ({r.ptt_push_sum >= 0 ? '+' : ''}{r.ptt_push_sum})
              </span>
            )}
          </td>
          <td className="px-2 py-2 text-right font-mono text-[11px]">
            {r.threads_mentions && r.threads_mentions > 0 ? (
              <span className="text-purple-300">{r.threads_mentions}</span>
            ) : (
              <span className="text-gray-600">—</span>
            )}
          </td>
          <td className="px-2 py-2 text-right font-mono text-[11px]">
            {r.analyst_weighted && r.analyst_weighted > 0 ? (
              <span className="text-red-300">{r.analyst_weighted.toFixed(1)}</span>
            ) : (
              <span className="text-gray-600">—</span>
            )}
          </td>
        </tr>
        {isOpen && (
          <tr className="bg-gray-950 border-t border-cyan-900/50">
            <td colSpan={14} className="p-4">
              {r.reasons.length > 0 && (
                <div className="mb-3 px-3 py-2 bg-cyan-900/15 border border-cyan-900 rounded">
                  <div className="text-[11px] text-cyan-300 font-semibold mb-1.5">📌 為什麼是「{v.text}」</div>
                  <ul className="text-[11px] text-cyan-100 space-y-0.5">
                    {r.reasons.map((reason, i) => (
                      <li key={i} className="flex gap-1"><span className="text-cyan-500">•</span><span>{reason}</span></li>
                    ))}
                  </ul>
                </div>
              )}
              {sum?.loading && (
                <div className="flex items-center gap-2 text-cyan-400 text-xs">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  抓新聞 + AI 摘要中（~30 秒）...
                </div>
              )}
              {sum?.error && <div className="text-rose-400 text-xs">錯誤：{sum.error}</div>}
              {sum && !sum.loading && sum.summary && (
                <div className="space-y-3">
                  <div className="bg-cyan-900/20 border border-cyan-800 rounded p-3">
                    <div className="flex items-center gap-1.5 mb-2 text-cyan-300 font-semibold text-xs">
                      <Sparkles className="w-3 h-3" />AI 摘要
                    </div>
                    <p className="text-sm text-cyan-100 leading-relaxed">{sum.summary.one_liner}</p>
                  </div>
                  {sum.summary.broker_targets?.length > 0 && (
                    <div className="bg-amber-900/10 border border-amber-900 rounded p-3">
                      <div className="text-amber-300 font-semibold text-xs mb-2">📊 從新聞抽出的券商目標價（{sum.summary.broker_targets.length} 筆）</div>
                      <table className="w-full text-[11px]">
                        <tbody>
                          {sum.summary.broker_targets.map((t, i) => (
                            <tr key={i} className="border-b border-amber-900/30 last:border-0">
                              <td className="py-1 pr-2 text-amber-200">{t.broker}</td>
                              <td className="py-1 pr-2 text-right font-mono font-bold text-amber-100">{t.target ?? '—'}</td>
                              <td className="py-1 pr-2 text-amber-400/70 text-[10px]">{t.note}</td>
                              <td className="py-1 text-right text-gray-500 text-[10px]">{t.date}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {sum.summary.catalysts.length > 0 && (
                      <div className="bg-emerald-900/10 border border-emerald-900 rounded p-3">
                        <div className="text-emerald-300 font-semibold text-xs mb-1.5 flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" />催化劑
                        </div>
                        <ul className="text-[11px] text-emerald-100 space-y-1">
                          {sum.summary.catalysts.map((c, i) => (
                            <li key={i} className="flex gap-1"><span className="text-emerald-500">•</span><span>{c}</span></li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {sum.summary.risks.length > 0 && (
                      <div className="bg-rose-900/10 border border-rose-900 rounded p-3">
                        <div className="text-rose-300 font-semibold text-xs mb-1.5 flex items-center gap-1">
                          <TrendingDown className="w-3 h-3" />風險
                        </div>
                        <ul className="text-[11px] text-rose-100 space-y-1">
                          {sum.summary.risks.map((c, i) => (
                            <li key={i} className="flex gap-1"><span className="text-rose-500">•</span><span>{c}</span></li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  {sum.articles.length > 0 && (
                    <div className="bg-gray-800/50 border border-gray-700 rounded p-3">
                      <div className="text-gray-300 font-semibold text-xs mb-2 flex items-center gap-1.5">
                        <Newspaper className="w-3 h-3" />原始新聞 ({sum.articles.length})
                      </div>
                      <div className="space-y-1 max-h-60 overflow-y-auto">
                        {sum.articles.map((a, i) => (
                          <a key={i} href={a.link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-1.5 text-[11px] text-gray-300 hover:text-cyan-300 group">
                            <ExternalLink className="w-3 h-3 mt-0.5 text-gray-600 group-hover:text-cyan-400 shrink-0" />
                            <span className="flex-1">
                              <span className="line-clamp-2">{a.title}</span>
                              <span className="text-[10px] text-gray-600">{a.source} · {a.published_at?.slice(0, 10)}</span>
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </td>
          </tr>
        )}
      </Fragment>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-cyan-900/10 border border-cyan-900 rounded-lg p-3 text-xs text-cyan-200">
        <strong className="font-semibold">🎯 綜合評估：</strong>
        合併分析師共識目標價（Yahoo IBES）+ 模型爆發力 + 月營收動能 + RSI + 價格動能，
        算出 <strong className="text-cyan-300">-100 ~ +100 綜合評分</strong>，給 🟢 多 / 🟡 中 / 🔴 空 直接結論。
        點任一檔展開 → 新聞 + AI 摘要券商目標價。
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gray-200 mb-3 flex items-center gap-2">
          <Target className="w-4 h-4 text-cyan-400" />
          綜合評估掃描
        </h2>

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              Tickers（空格 / 換行 / 逗號分隔）
            </label>
            <textarea
              value={tickersText}
              onChange={(e) => setTickersText(e.target.value)}
              placeholder="2330 2454 ..."
              rows={3}
              className="w-full px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-xs text-gray-200 focus:outline-none focus:border-cyan-500 font-mono"
            />
          </div>

          <div className="flex flex-wrap gap-2 text-[11px]">
            <button
              onClick={loadAllFutures}
              disabled={loading}
              className="px-2 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-cyan-300"
            >
              📋 全部股期 (247)
            </button>
            <button
              onClick={loadWatchlist}
              disabled={loading}
              className="px-2 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-cyan-300"
            >
              ⭐ 自選股
            </button>
            <button
              onClick={() => setTickersText(DEFAULT_TICKERS)}
              disabled={loading}
              className="px-2 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-gray-400"
            >
              ↺ 重置
            </button>
          </div>

          <button
            onClick={handleScan}
            disabled={loading}
            className="w-full px-4 py-2 bg-cyan-600 hover:bg-cyan-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Target className="w-4 h-4" />}
            {loading && progress ? `掃描中 ${progress.done}/${progress.total} ...` : '綜合評估'}
          </button>

          {error && (
            <div className="px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
              {error}
            </div>
          )}
        </div>
      </div>

      {meta && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
          <div className="px-4 py-2 border-b border-gray-800 flex items-center gap-2 flex-wrap text-xs">
            <span className="text-cyan-300 font-semibold">共 {meta.count} 檔</span>
            <button
              onClick={() => setFilterVerdict(filterVerdict === 'all' ? 'all' : 'all')}
              className={clsx('px-2 py-0.5 rounded transition-colors', filterVerdict === 'all' ? 'bg-cyan-700 text-white' : 'bg-gray-800 border border-gray-700 text-gray-400 hover:text-cyan-300')}
            >
              全部
            </button>
            <button
              onClick={() => setFilterVerdict(filterVerdict === 'bullish' ? 'all' : 'bullish')}
              className={clsx('px-2 py-0.5 rounded transition-colors', filterVerdict === 'bullish' ? 'bg-emerald-700 text-white' : 'bg-emerald-900/40 border border-emerald-800 text-emerald-300 hover:bg-emerald-900/60')}
            >
              🟢 看多 {meta.strong_buy + meta.buy}
            </button>
            <button
              onClick={() => setFilterVerdict(filterVerdict === 'bearish' ? 'all' : 'bearish')}
              className={clsx('px-2 py-0.5 rounded transition-colors', filterVerdict === 'bearish' ? 'bg-rose-700 text-white' : 'bg-rose-900/40 border border-rose-800 text-rose-300 hover:bg-rose-900/60')}
            >
              🔴 看空 {meta.strong_sell + meta.sell}
            </button>
            <span className="text-gray-600">|</span>
            <span className="bg-emerald-700 text-emerald-50 px-1.5 py-0.5 rounded text-[10px]">強多 {meta.strong_buy}</span>
            <span className="bg-emerald-900/60 border border-emerald-700 text-emerald-200 px-1.5 py-0.5 rounded text-[10px]">偏多 {meta.buy}</span>
            <span className="bg-gray-800 border border-gray-700 text-gray-300 px-1.5 py-0.5 rounded text-[10px]">中性 {meta.neutral}</span>
            <span className="bg-rose-900/60 border border-rose-700 text-rose-200 px-1.5 py-0.5 rounded text-[10px]">偏空 {meta.sell}</span>
            <span className="bg-rose-700 text-rose-50 px-1.5 py-0.5 rounded text-[10px]">警示 {meta.strong_sell}</span>
            <button
              onClick={() => setGroupByIndustry(!groupByIndustry)}
              className={clsx('ml-auto px-2 py-0.5 rounded border transition-colors', groupByIndustry ? 'bg-cyan-700 border-cyan-600 text-white' : 'border-gray-700 text-gray-400 hover:text-cyan-300')}
            >
              {groupByIndustry ? '✓ 依產業分組' : '依產業分組'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-800 text-gray-400">
                <tr>
                  <th className="px-2 py-2 text-left font-medium sticky left-0 bg-gray-800 z-10">Ticker</th>
                  <th className="px-2 py-2 text-left font-medium">名稱</th>
                  <th className="px-2 py-2 text-center font-medium">評等</th>
                  <th className="px-2 py-2 text-right font-medium" title="-100 ~ +100">綜分</th>
                  <th className="px-2 py-2 text-right font-medium">現價</th>
                  <th className="px-2 py-2 text-right font-medium" title="分析師共識目標價（mean）">目標價</th>
                  <th className="px-2 py-2 text-right font-medium" title="分析師共識目標價缺口">缺口</th>
                  <th className="px-2 py-2 text-right font-medium" title="模型推估 1-3M">爆發</th>
                  <th className="px-2 py-2 text-right font-medium" title="月營收 YoY 3M">營收</th>
                  <th className="px-2 py-2 text-right font-medium" title="3M 報酬">3M</th>
                  <th className="px-2 py-2 text-right font-medium">RSI</th>
                  <th className="px-2 py-2 text-right font-medium" title="PTT 股票板提及次數">📋 PTT</th>
                  <th className="px-2 py-2 text-right font-medium" title="Threads 提及次數">@ TH</th>
                  <th className="px-2 py-2 text-right font-medium" title="YouTube 分析師加權討論度">📺 YT</th>
                </tr>
              </thead>
              <tbody>
                {groupByIndustry && groupedRows && groupedRows.flatMap((g) => [
                  <tr key={`group-${g.industry}`} className="bg-gray-800/70 border-t-2 border-cyan-900/50">
                    <td colSpan={14} className="px-3 py-1.5 text-[11px]">
                      <span className="text-cyan-300 font-semibold">▸ {g.industry}</span>
                      <span className="ml-2 text-gray-500">{g.items.length} 檔</span>
                      <span className="ml-2 text-emerald-400">🟢 {g.bullishCount}</span>
                      <span className="ml-2 text-rose-400">🔴 {g.bearishCount}</span>
                      <span className="ml-2 text-gray-400">平均 {g.avgScore >= 0 ? '+' : ''}{g.avgScore.toFixed(1)}</span>
                    </td>
                  </tr>,
                  ...g.items.map((r) => renderRow(r))
                ])}
                {!groupByIndustry && filteredRows.map((r) => renderRow(r))}
                {/* unreachable */}
                {false && [].map((r: ComprehensiveRow) => {
                  const isOpen = expanded[r.ticker];
                  const sum = summaries[r.ticker];
                  const v = VERDICT_LABEL[r.verdict];
                  return (
                    <Fragment key={r.ticker}>
                      <tr
                        onClick={() => toggleExpand(r.ticker)}
                        className={clsx(
                          'border-t border-gray-800 text-gray-300 hover:bg-gray-800/50 cursor-pointer transition-colors',
                          r.verdict === 'no_data' && 'opacity-50',
                          r.verdict === 'strong_sell' && 'bg-rose-950/30',
                          r.verdict === 'strong_buy' && 'bg-emerald-950/30',
                          isOpen && '!bg-cyan-950/40'
                        )}
                      >
                        <td className="px-2 py-2 font-mono text-cyan-300">{r.ticker}</td>
                        <td className="px-2 py-2 text-gray-200">{r.name || '—'}</td>
                        <td className="px-2 py-2 text-center">
                          <span className={clsx('inline-block px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap', v.color)}>
                            {v.emoji} {v.text}
                          </span>
                        </td>
                        <td className={clsx('px-2 py-2 text-right font-mono font-bold',
                          r.composite > 20 ? 'text-emerald-300' :
                          r.composite > 5 ? 'text-emerald-400' :
                          r.composite > -5 ? 'text-gray-300' :
                          r.composite > -20 ? 'text-rose-400' : 'text-rose-300'
                        )}>
                          {r.composite >= 0 ? '+' : ''}{r.composite.toFixed(1)}
                        </td>
                        <td className="px-2 py-2 text-right font-mono">{fmt(r.current_price, 2)}</td>
                        <td className="px-2 py-2 text-right font-mono text-amber-300">{fmt(r.target_mean, 2)}</td>
                        <td className={clsx('px-2 py-2 text-right font-mono', colorPct(r.gap_pct))}>
                          {fmtPct(r.gap_pct)}
                          {r.analyst_count !== null && (
                            <span className="text-[9px] text-gray-500 ml-0.5">/{r.analyst_count}</span>
                          )}
                        </td>
                        <td className={clsx('px-2 py-2 text-right font-mono', colorPct(r.forecast_pct))}>
                          {fmtPct(r.forecast_pct)}
                        </td>
                        <td className={clsx('px-2 py-2 text-right font-mono', colorPct(r.revenue_yoy_3m))}>
                          {fmtPct(r.revenue_yoy_3m)}
                        </td>
                        <td className={clsx('px-2 py-2 text-right font-mono',
                          r.return_3m === null ? 'text-gray-500' :
                          r.return_3m > 80 ? 'text-rose-300 font-bold' :
                          r.return_3m > 20 ? 'text-emerald-400' :
                          r.return_3m < -10 ? 'text-rose-400' : 'text-gray-300'
                        )}>
                          {fmtPct(r.return_3m)}
                        </td>
                        <td className={clsx('px-2 py-2 text-right font-mono',
                          r.rsi_14 === null ? 'text-gray-500' :
                          r.rsi_14 < 30 ? 'text-emerald-300 font-bold' :
                          r.rsi_14 > 70 ? 'text-rose-400' : 'text-gray-300'
                        )}>
                          {r.rsi_14 !== null ? r.rsi_14.toFixed(0) : '—'}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-gray-950 border-t border-cyan-900/50">
                          <td colSpan={14} className="p-4">
                            {r.reasons.length > 0 && (
                              <div className="mb-3 px-3 py-2 bg-cyan-900/15 border border-cyan-900 rounded">
                                <div className="text-[11px] text-cyan-300 font-semibold mb-1.5">📌 為什麼是「{v.text}」</div>
                                <ul className="text-[11px] text-cyan-100 space-y-0.5">
                                  {r.reasons.map((reason, i) => (
                                    <li key={i} className="flex gap-1">
                                      <span className="text-cyan-500">•</span>
                                      <span>{reason}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            {sum?.loading && (
                              <div className="flex items-center gap-2 text-cyan-400 text-xs">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                抓新聞 + AI 摘要中（~30 秒）...
                              </div>
                            )}
                            {sum?.error && <div className="text-rose-400 text-xs">錯誤：{sum.error}</div>}
                            {sum && !sum.loading && sum.summary && (
                              <div className="space-y-3">
                                <div className="bg-cyan-900/20 border border-cyan-800 rounded p-3">
                                  <div className="flex items-center gap-1.5 mb-2 text-cyan-300 font-semibold text-xs">
                                    <Sparkles className="w-3 h-3" />
                                    AI 摘要
                                  </div>
                                  <p className="text-sm text-cyan-100 leading-relaxed">{sum.summary.one_liner}</p>
                                </div>

                                {sum.summary.broker_targets?.length > 0 && (
                                  <div className="bg-amber-900/10 border border-amber-900 rounded p-3">
                                    <div className="text-amber-300 font-semibold text-xs mb-2">
                                      📊 從新聞抽出的券商目標價（{sum.summary.broker_targets.length} 筆）
                                    </div>
                                    <table className="w-full text-[11px]">
                                      <tbody>
                                        {sum.summary.broker_targets.map((t, i) => (
                                          <tr key={i} className="border-b border-amber-900/30 last:border-0">
                                            <td className="py-1 pr-2 text-amber-200">{t.broker}</td>
                                            <td className="py-1 pr-2 text-right font-mono font-bold text-amber-100">{t.target ?? '—'}</td>
                                            <td className="py-1 pr-2 text-amber-400/70 text-[10px]">{t.note}</td>
                                            <td className="py-1 text-right text-gray-500 text-[10px]">{t.date}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {sum.summary.catalysts.length > 0 && (
                                    <div className="bg-emerald-900/10 border border-emerald-900 rounded p-3">
                                      <div className="text-emerald-300 font-semibold text-xs mb-1.5 flex items-center gap-1">
                                        <TrendingUp className="w-3 h-3" />催化劑
                                      </div>
                                      <ul className="text-[11px] text-emerald-100 space-y-1">
                                        {sum.summary.catalysts.map((c, i) => (
                                          <li key={i} className="flex gap-1"><span className="text-emerald-500">•</span><span>{c}</span></li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {sum.summary.risks.length > 0 && (
                                    <div className="bg-rose-900/10 border border-rose-900 rounded p-3">
                                      <div className="text-rose-300 font-semibold text-xs mb-1.5 flex items-center gap-1">
                                        <TrendingDown className="w-3 h-3" />風險
                                      </div>
                                      <ul className="text-[11px] text-rose-100 space-y-1">
                                        {sum.summary.risks.map((c, i) => (
                                          <li key={i} className="flex gap-1"><span className="text-rose-500">•</span><span>{c}</span></li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>

                                {sum.articles.length > 0 && (
                                  <div className="bg-gray-800/50 border border-gray-700 rounded p-3">
                                    <div className="text-gray-300 font-semibold text-xs mb-2 flex items-center gap-1.5">
                                      <Newspaper className="w-3 h-3" />原始新聞 ({sum.articles.length})
                                    </div>
                                    <div className="space-y-1 max-h-60 overflow-y-auto">
                                      {sum.articles.map((a, i) => (
                                        <a
                                          key={i}
                                          href={a.link}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="flex items-start gap-1.5 text-[11px] text-gray-300 hover:text-cyan-300 group"
                                        >
                                          <ExternalLink className="w-3 h-3 mt-0.5 text-gray-600 group-hover:text-cyan-400 shrink-0" />
                                          <span className="flex-1">
                                            <span className="line-clamp-2">{a.title}</span>
                                            <span className="text-[10px] text-gray-600">{a.source} · {a.published_at?.slice(0, 10)}</span>
                                          </span>
                                        </a>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2 border-t border-gray-800 text-[10px] text-gray-500">
            <span>綜分權重：分析師缺口 35% + 爆發力 20% + 月營收 20% + 價格動能 15% + RSI 8% + PTT 推噓 5% + 📺 YT 4% + Threads 3%</span>
            <span className="ml-3 text-gray-600">所有訊號合一，不是建議，是給你看的「現在多空力道平衡」</span>
          </div>
        </div>
      )}
    </div>
  );
}

// 匯出新名稱（向後相容）
export { TargetGapPanel as ComprehensivePanel };

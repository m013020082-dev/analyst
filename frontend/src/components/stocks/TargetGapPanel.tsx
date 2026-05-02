import { Fragment, useState } from 'react';
import { Target, Loader2, Newspaper, Sparkles, ExternalLink, Users } from 'lucide-react';
import clsx from 'clsx';
import {
  fetchTargetGap,
  fetchNewsSummary,
  fetchUniverseTickers,
  TargetGapRow,
  NewsSummary,
  NewsItem,
} from '../../api/client';
import { useWatchlist } from './useWatchlist';

const DEFAULT_TICKERS = '2330 2454 2317 2308 2382 2412 3711 3037 3034 6669 6533 8016 6515 3661 2882 1216 2207 8112';

export function TargetGapPanel() {
  const [tickersText, setTickersText] = useState(DEFAULT_TICKERS);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const { items: watchlistItems } = useWatchlist();
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<TargetGapRow[]>([]);
  const [meta, setMeta] = useState<{ count: number; with_data: number } | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [summaries, setSummaries] = useState<Record<string, {
    loading: boolean;
    summary: NewsSummary | null;
    articles: NewsItem[];
    error?: string;
  }>>({});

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
      // 大於 100 檔分批跑（後端上限）
      const chunkSize = 100;
      const allRows: TargetGapRow[] = [];
      let totalCount = 0;
      let withData = 0;
      for (let i = 0; i < tickers.length; i += chunkSize) {
        setProgress({ done: i, total: tickers.length });
        const chunk = tickers.slice(i, i + chunkSize);
        const r = await fetchTargetGap(chunk);
        allRows.push(...r.rows);
        totalCount += r.count;
        withData += r.with_data;
      }
      // 重新依 gap 排序（後端各批已排，合併後再排一次）
      allRows.sort((a, b) => (b.gap_pct ?? -9999) - (a.gap_pct ?? -9999));
      setRows(allRows);
      setMeta({ count: totalCount, with_data: withData });
    } catch (e) {
      setError(e instanceof Error ? e.message : '掃描失敗');
    } finally {
      setLoading(false);
      setProgress(null);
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

  const toggleExpand = (ticker: string) => {
    setExpanded((p) => ({ ...p, [ticker]: !p[ticker] }));
    if (!summaries[ticker]) {
      loadSummary(ticker);
    }
  };

  const loadSummary = async (ticker: string) => {
    setSummaries((p) => ({ ...p, [ticker]: { loading: true, summary: null, articles: [] } }));
    try {
      const r = await fetchNewsSummary(ticker, 12);
      setSummaries((p) => ({
        ...p,
        [ticker]: { loading: false, summary: r.summary, articles: r.articles },
      }));
    } catch (e) {
      setSummaries((p) => ({
        ...p,
        [ticker]: {
          loading: false,
          summary: null,
          articles: [],
          error: e instanceof Error ? e.message : '摘要失敗',
        },
      }));
    }
  };

  const fmt = (n: number | null, d = 1) => (n === null || n === undefined ? '—' : n.toFixed(d));
  const fmtPct = (n: number | null) => (n === null ? '—' : (n >= 0 ? '+' : '') + n.toFixed(1) + '%');
  const gapColor = (n: number | null) => {
    if (n === null) return 'text-gray-500';
    if (n > 30) return 'text-emerald-300 font-bold';
    if (n > 10) return 'text-emerald-400';
    if (n > -10) return 'text-gray-300';
    if (n > -30) return 'text-rose-400';
    return 'text-rose-300 font-bold';
  };

  return (
    <div className="space-y-4">
      <div className="bg-cyan-900/10 border border-cyan-900 rounded-lg p-3 text-xs text-cyan-200">
        <strong className="font-semibold">🎯 目標價缺口（台股）：</strong>
        透過 Yahoo Finance 抓分析師共識目標價，找出與現價缺口最大的標的。
        <strong className="text-cyan-300">點任一檔可展開新聞 + AI 摘要券商目標價清單。</strong>
        <div className="mt-1 text-[10px] text-cyan-400/80">
          資料源：Yahoo Finance（IBES Estimates）+ Google News + 鉅亨網 + MiniMax 摘要
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gray-200 mb-3 flex items-center gap-2">
          <Target className="w-4 h-4 text-cyan-400" />
          目標價缺口掃描
        </h2>

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">
              Tickers（空格 / 換行 / 逗號分隔；4-6 數字 = 台股，字母 = 美股）
            </label>
            <textarea
              value={tickersText}
              onChange={(e) => setTickersText(e.target.value)}
              placeholder="2330 2454 NVDA AAPL ..."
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
              📋 載入全部股期 (247)
            </button>
            <button
              onClick={loadWatchlist}
              disabled={loading}
              className="px-2 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-cyan-300"
            >
              ⭐ 用自選股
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
            {loading && progress
              ? `掃描中 ${progress.done}/${progress.total} ...`
              : '掃描目標價'}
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
          <div className="px-4 py-2 border-b border-gray-800 flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-cyan-300 flex-1">
              共 {meta.count} 檔，{meta.with_data} 檔有分析師覆蓋
            </h3>
            <span className="text-[10px] text-gray-500">點 row 展開新聞 + AI 摘要</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-800 text-gray-400">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Ticker</th>
                  <th className="px-3 py-2 text-left font-medium">名稱</th>
                  <th className="px-3 py-2 text-right font-medium">現價</th>
                  <th className="px-3 py-2 text-right font-medium" title="共識（mean）目標價">共識</th>
                  <th className="px-3 py-2 text-right font-medium">最低 / 最高</th>
                  <th className="px-3 py-2 text-right font-medium">缺口</th>
                  <th className="px-3 py-2 text-right font-medium" title="覆蓋的分析師人數">分析師</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const isOpen = expanded[r.ticker];
                  const sum = summaries[r.ticker];
                  return (
                    <Fragment key={r.ticker}>
                      <tr
                        onClick={() => toggleExpand(r.ticker)}
                        className={clsx(
                          'border-t border-gray-800 text-gray-300 hover:bg-gray-800/50 cursor-pointer transition-colors',
                          !r.has_data && 'opacity-50',
                          isOpen && 'bg-cyan-950/30'
                        )}
                      >
                        <td className="px-3 py-2 font-mono text-cyan-300">
                          {r.ticker}
                          {r.symbol && r.symbol !== r.ticker && r.market === 'tw' && r.symbol.endsWith('.TWO') && (
                            <span className="text-[9px] text-gray-500 ml-1">櫃</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-gray-200">{r.name || '—'}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmt(r.current_price, 2)}</td>
                        <td className="px-3 py-2 text-right font-mono text-amber-300">{fmt(r.target_mean, 2)}</td>
                        <td className="px-3 py-2 text-right font-mono text-[10px] text-gray-400">
                          {fmt(r.target_low, 0)} / {fmt(r.target_high, 0)}
                        </td>
                        <td className={clsx('px-3 py-2 text-right font-mono', gapColor(r.gap_pct))}>
                          {fmtPct(r.gap_pct)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-gray-400">
                          {r.analyst_count !== null ? (
                            <span className="inline-flex items-center gap-0.5">
                              <Users className="w-3 h-3" />
                              {r.analyst_count}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-gray-950 border-t border-cyan-900/50">
                          <td colSpan={7} className="p-4">
                            {sum?.loading && (
                              <div className="flex items-center gap-2 text-cyan-400 text-xs">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                抓新聞 + AI 摘要中（~30 秒）...
                              </div>
                            )}
                            {sum?.error && (
                              <div className="text-rose-400 text-xs">錯誤：{sum.error}</div>
                            )}
                            {sum && !sum.loading && sum.summary && (
                              <div className="space-y-3">
                                <div className="bg-cyan-900/20 border border-cyan-800 rounded p-3">
                                  <div className="flex items-center gap-1.5 mb-2 text-cyan-300 font-semibold text-xs">
                                    <Sparkles className="w-3 h-3" />
                                    AI 一句話總結
                                  </div>
                                  <p className="text-sm text-cyan-100 leading-relaxed">{sum.summary.one_liner}</p>
                                </div>

                                {sum.summary.broker_targets && sum.summary.broker_targets.length > 0 && (
                                  <div className="bg-amber-900/10 border border-amber-900 rounded p-3">
                                    <div className="text-amber-300 font-semibold text-xs mb-2">
                                      📊 從新聞抽出的券商目標價（{sum.summary.broker_targets.length} 筆）
                                    </div>
                                    <table className="w-full text-[11px]">
                                      <tbody>
                                        {sum.summary.broker_targets.map((t, i) => (
                                          <tr key={i} className="border-b border-amber-900/30 last:border-0">
                                            <td className="py-1 pr-2 text-amber-200">{t.broker}</td>
                                            <td className="py-1 pr-2 text-right font-mono font-bold text-amber-100">
                                              {t.target ?? '—'}
                                            </td>
                                            <td className="py-1 pr-2 text-amber-400/70 text-[10px]">{t.note}</td>
                                            <td className="py-1 text-right text-gray-500 text-[10px]">{t.date}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                    {sum.summary.consensus && (
                                      <div className="mt-2 pt-2 border-t border-amber-900 text-[10px] text-amber-400">
                                        AI 抽出共識區間：{sum.summary.consensus.min ?? '—'} ~{' '}
                                        {sum.summary.consensus.max ?? '—'}（中位數{' '}
                                        {sum.summary.consensus.median ?? '—'}，n={sum.summary.consensus.n}）
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {sum.summary.catalysts.length > 0 && (
                                    <div className="bg-emerald-900/10 border border-emerald-900 rounded p-3">
                                      <div className="text-emerald-300 font-semibold text-xs mb-1.5">🚀 催化劑</div>
                                      <ul className="text-[11px] text-emerald-100 space-y-1">
                                        {sum.summary.catalysts.map((c, i) => (
                                          <li key={i} className="flex gap-1">
                                            <span className="text-emerald-500">•</span>
                                            <span>{c}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                  {sum.summary.risks.length > 0 && (
                                    <div className="bg-rose-900/10 border border-rose-900 rounded p-3">
                                      <div className="text-rose-300 font-semibold text-xs mb-1.5">⚠️ 風險</div>
                                      <ul className="text-[11px] text-rose-100 space-y-1">
                                        {sum.summary.risks.map((c, i) => (
                                          <li key={i} className="flex gap-1">
                                            <span className="text-rose-500">•</span>
                                            <span>{c}</span>
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>

                                {sum.articles.length > 0 && (
                                  <div className="bg-gray-800/50 border border-gray-700 rounded p-3">
                                    <div className="text-gray-300 font-semibold text-xs mb-2 flex items-center gap-1.5">
                                      <Newspaper className="w-3 h-3" />
                                      原始新聞 ({sum.articles.length} 筆)
                                    </div>
                                    <div className="space-y-1.5 max-h-60 overflow-y-auto">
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
                                            <span className="text-[10px] text-gray-600">
                                              {a.source} · {a.published_at?.slice(0, 10)}
                                            </span>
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

          <div className="px-4 py-2 border-t border-gray-800 text-[11px] text-gray-500">
            <span className="text-cyan-400">缺口</span> = 共識目標價 vs 現價的百分比差，正值代表分析師看好（上漲空間），負值代表分析師認為高估。
          </div>
        </div>
      )}
    </div>
  );
}

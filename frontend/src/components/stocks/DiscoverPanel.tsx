import { useEffect, useState } from 'react';
import { Radar, Loader2, Check, X, Star, TrendingUp, BarChart3 } from 'lucide-react';
import clsx from 'clsx';
import {
  discoverPotentialStocks,
  getUniverses,
  DiscoverRow,
  DiscoverMode,
  UniverseInfo,
} from '../../api/client';
import { useWatchlist } from './useWatchlist';

const MODES: { value: DiscoverMode; label: string; description: string }[] = [
  { value: 'revenue_growth', label: '營收成長', description: '看月營收 YoY 成長動能（台股最關鍵）' },
  { value: 'price_momentum', label: '價格動能', description: '看股價近期報酬，趨勢持續性' },
  { value: 'dual', label: '雙動能（推薦）', description: '營收 60% + 價格 40% 加權；穩健潛力股' },
  { value: 'mean_reversion', label: '均值回歸', description: 'RSI 超賣 / 跌破 Bollinger 下軌；找跌深反彈' },
];

export function DiscoverPanel() {
  const [universes, setUniverses] = useState<UniverseInfo[]>([]);
  const [universe, setUniverse] = useState<string>('tw_ai');
  const [customTickers, setCustomTickers] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [mode, setMode] = useState<DiscoverMode>('dual');
  const [minYoy, setMinYoy] = useState(15);
  const [minStreak, setMinStreak] = useState(2);
  const [minPrice3m, setMinPrice3m] = useState(0);
  const [minPrice6m, setMinPrice6m] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<DiscoverRow[]>([]);
  const [meta, setMeta] = useState<{ total: number; passing: number } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [groupByIndustry, setGroupByIndustry] = useState(false);
  type SortKey = 'score' | 'forecast' | 'close' | 'yoy3m' | 'streak' | 'r3m' | 'r6m' | 'rsi' | 'bb';
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSortClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const getSortValue = (r: DiscoverRow, key: SortKey): number => {
    switch (key) {
      case 'forecast': return r.forecast?.expected_pct ?? -9999;
      case 'score': return r.composite_score ?? -9999;
      case 'close': return r.latest_close ?? -9999;
      case 'yoy3m': return r.revenue_yoy_3m ?? -9999;
      case 'streak': return r.positive_yoy_streak ?? -9999;
      case 'r3m': return r.return_3m ?? -9999;
      case 'r6m': return r.return_6m ?? -9999;
      case 'rsi': return r.rsi_14 ?? -9999;
      case 'bb': return r.bb_position ?? -9999;
    }
  };

  const sortIndicator = (key: SortKey) =>
    sortKey === key ? <span className="ml-0.5 text-pink-300">{sortDir === 'desc' ? '↓' : '↑'}</span> : null;

  const { add: addToWatchlist, has: hasInWatchlist } = useWatchlist();

  useEffect(() => {
    getUniverses().then(({ universes }) => setUniverses(universes)).catch(() => setUniverses([]));
  }, []);

  const handleRun = async () => {
    setError(null);
    setLoading(true);
    setRows([]);
    setMeta(null);
    try {
      const params: Parameters<typeof discoverPotentialStocks>[0] = {
        mode,
        min_yoy: minYoy,
        min_streak: minStreak,
        min_price_3m: minPrice3m,
        min_price_6m: minPrice6m,
      };
      if (useCustom) {
        const tickers = customTickers.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
        if (tickers.length === 0) {
          setError('請輸入至少一個 ticker');
          setLoading(false);
          return;
        }
        params.custom_tickers = tickers;
      } else {
        params.universe = universe;
      }
      const r = await discoverPotentialStocks(params);
      setRows(r.rows);
      setMeta({ total: r.total, passing: r.passing });
    } catch (err) {
      setError(err instanceof Error ? err.message : '掃描失敗');
    } finally {
      setLoading(false);
    }
  };

  const fmt = (x: number | null) =>
    x === null ? '—' : `${x >= 0 ? '+' : ''}${x.toFixed(1)}%`;

  const colorClass = (x: number | null) => {
    if (x === null) return 'text-gray-500';
    if (x >= 30) return 'text-emerald-300 font-bold';
    if (x >= 0) return 'text-emerald-400';
    if (x >= -10) return 'text-rose-400';
    return 'text-rose-300 font-bold';
  };

  const filteredRows = showAll ? rows : rows.filter((r) => r.passes);
  const visibleRows = [...filteredRows].sort((a, b) => {
    const av = getSortValue(a, sortKey);
    const bv = getSortValue(b, sortKey);
    return sortDir === 'desc' ? bv - av : av - bv;
  });

  // 「過熱訊號」判定：歷史分數很高但前瞻爆發力是高信心負值
  const isOverheatedTrap = (r: DiscoverRow): boolean => {
    if (!r.forecast) return false;
    return r.forecast.confidence === 'high' && r.forecast.expected_pct < -5 && (r.composite_score ?? 0) > 30;
  };

  const renderForecastCell = (r: DiscoverRow) => {
    if (!r.forecast) return <td className="px-3 py-2 text-right font-mono text-gray-600">—</td>;
    const f = r.forecast;
    const colorCls =
      f.expected_pct >= 8
        ? 'text-emerald-300 font-bold'
        : f.expected_pct >= 0
          ? 'text-emerald-400'
          : f.expected_pct >= -8
            ? 'text-rose-400'
            : 'text-rose-300 font-bold';
    const confDot = f.confidence === 'high' ? '●●●' : f.confidence === 'medium' ? '●●○' : '●○○';
    const confColor =
      f.confidence === 'high' ? 'text-emerald-400' : f.confidence === 'medium' ? 'text-amber-400' : 'text-gray-500';
    return (
      <td
        className="px-3 py-2 text-right font-mono whitespace-nowrap"
        title={`${f.rationale}\n區間：${f.low_pct >= 0 ? '+' : ''}${f.low_pct}% ~ ${f.high_pct >= 0 ? '+' : ''}${f.high_pct}%\n信心度：${f.confidence}（訊號延伸推算非預測）`}
      >
        <span className={colorCls}>{f.expected_pct >= 0 ? '+' : ''}{f.expected_pct}%</span>
        <span className="text-[9px] text-gray-500 ml-0.5">/1-3M</span>
        <span className={clsx('text-[8px] ml-1 tracking-tighter', confColor)}>{confDot}</span>
      </td>
    );
  };

  // 依產業分組（用 passing rows 統計，全部 rows 顯示）
  const industryStats = (() => {
    const buckets = new Map<string, { passing: number; total: number; sumScore: number }>();
    for (const r of rows) {
      const key = r.industry || '其他 / 未分類';
      const b = buckets.get(key) || { passing: 0, total: 0, sumScore: 0 };
      b.total++;
      if (r.passes) b.passing++;
      if (typeof r.composite_score === 'number') b.sumScore += r.composite_score;
      buckets.set(key, b);
    }
    return Array.from(buckets.entries())
      .map(([industry, b]) => ({
        industry,
        passing: b.passing,
        total: b.total,
        avgScore: b.total > 0 ? b.sumScore / b.total : 0,
      }))
      .sort((a, b) => (b.passing - a.passing) || (b.avgScore - a.avgScore));
  })();

  const groupedRows = (() => {
    if (!groupByIndustry) return null;
    const map = new Map<string, typeof visibleRows>();
    for (const r of visibleRows) {
      const key = r.industry || '其他 / 未分類';
      const arr = map.get(key) || [];
      arr.push(r);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort((a, b) => {
      const aPassing = a[1].filter((r) => r.passes).length;
      const bPassing = b[1].filter((r) => r.passes).length;
      return bPassing - aPassing || b[1].length - a[1].length;
    });
  })();

  return (
    <div className="space-y-4">
      <div className="bg-pink-900/10 border border-pink-900 rounded-lg p-3 text-xs text-pink-200">
        <strong className="font-semibold">🎯 潛力股雷達：</strong>
        在預設 universe 或自訂清單裡，依「營收成長 + 價格動能」打分數，篩出近期最有動能的股票。
        資料源：FinMind（月營收 + 股價）。<strong className="text-pink-300">不是買入訊號，是「值得進一步研究」的候選。</strong>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gray-200 mb-3 flex items-center gap-2">
          <Radar className="w-4 h-4 text-pink-400" />
          潛力股雷達
        </h2>

        <div className="space-y-3">
          {/* Universe selector */}
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">掃描範圍</label>
            <div className="flex gap-1.5 flex-wrap">
              <button
                onClick={() => setUseCustom(false)}
                className={clsx(
                  'px-2.5 py-1 text-xs rounded border transition-colors',
                  !useCustom ? 'bg-pink-900/40 text-pink-200 border-pink-700' : 'bg-gray-800 text-gray-400 border-gray-700'
                )}
              >
                預設 Universe
              </button>
              <button
                onClick={() => setUseCustom(true)}
                className={clsx(
                  'px-2.5 py-1 text-xs rounded border transition-colors',
                  useCustom ? 'bg-pink-900/40 text-pink-200 border-pink-700' : 'bg-gray-800 text-gray-400 border-gray-700'
                )}
              >
                自訂 Tickers
              </button>
            </div>

            {!useCustom && (
              <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {universes.map((u) => (
                  <button
                    key={u.key}
                    onClick={() => setUniverse(u.key)}
                    className={clsx(
                      'px-2.5 py-1.5 text-xs rounded border text-left transition-colors',
                      universe === u.key
                        ? 'bg-pink-900/30 text-pink-200 border-pink-700'
                        : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700'
                    )}
                  >
                    <div>{u.label}</div>
                    <div className="text-[10px] text-gray-500">{u.count} 檔</div>
                  </button>
                ))}
              </div>
            )}

            {useCustom && (
              <textarea
                value={customTickers}
                onChange={(e) => setCustomTickers(e.target.value)}
                rows={3}
                placeholder="2330&#10;2454&#10;6669"
                className="mt-2 w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-pink-500 font-mono"
              />
            )}
          </div>

          {/* Mode selector */}
          <div>
            <label className="block text-xs text-gray-400 mb-1.5">策略模式</label>
            <div className="flex gap-1.5 flex-wrap">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  onClick={() => setMode(m.value)}
                  className={clsx(
                    'px-2.5 py-1.5 text-xs rounded border text-left transition-colors',
                    mode === m.value
                      ? 'bg-pink-900/30 text-pink-200 border-pink-700'
                      : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700'
                  )}
                >
                  <div className="font-semibold">{m.label}</div>
                  <div className="text-[10px] text-gray-500">{m.description}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Thresholds */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(mode === 'revenue_growth' || mode === 'dual') && (
              <>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-0.5">營收 YoY 門檻 (%)</label>
                  <input
                    type="number"
                    value={minYoy}
                    onChange={(e) => setMinYoy(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-xs text-gray-200 focus:outline-none focus:border-pink-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-0.5">連續正成長月數</label>
                  <input
                    type="number"
                    value={minStreak}
                    onChange={(e) => setMinStreak(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-xs text-gray-200 focus:outline-none focus:border-pink-500 font-mono"
                  />
                </div>
              </>
            )}
            {(mode === 'price_momentum' || mode === 'dual') && (
              <>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-0.5">3M 報酬 ≥ (%)</label>
                  <input
                    type="number"
                    value={minPrice3m}
                    onChange={(e) => setMinPrice3m(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-xs text-gray-200 focus:outline-none focus:border-pink-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-gray-500 mb-0.5">6M 報酬 ≥ (%)</label>
                  <input
                    type="number"
                    value={minPrice6m}
                    onChange={(e) => setMinPrice6m(Number(e.target.value))}
                    className="w-full px-2 py-1.5 bg-gray-800 border border-gray-700 rounded text-xs text-gray-200 focus:outline-none focus:border-pink-500 font-mono"
                  />
                </div>
              </>
            )}
          </div>

          <button
            onClick={handleRun}
            disabled={loading}
            className="w-full px-4 py-2 bg-pink-600 hover:bg-pink-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radar className="w-4 h-4" />}
            掃描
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
          <div className="px-4 py-2 border-b border-gray-800 flex items-center gap-3 flex-wrap">
            <h3 className="text-sm font-semibold text-pink-300 flex-1">
              掃描結果：{meta.passing} / {meta.total} 檔通過篩選
            </h3>
            <span className="text-[10px] text-gray-500">點欄位排序</span>
            <button
              onClick={() => setGroupByIndustry(!groupByIndustry)}
              className={clsx(
                'text-[11px] px-2 py-0.5 rounded border transition-colors',
                groupByIndustry
                  ? 'bg-pink-900/40 border-pink-700 text-pink-200'
                  : 'border-gray-700 text-gray-400 hover:border-pink-700 hover:text-pink-300'
              )}
            >
              {groupByIndustry ? '✓ 依產業分組' : '依產業分組'}
            </button>
            <button
              onClick={() => setShowAll(!showAll)}
              className="text-[11px] text-pink-400 hover:text-pink-300 underline underline-offset-2"
            >
              {showAll ? '只看通過的' : '顯示全部'}
            </button>
          </div>

          {industryStats.length > 1 && (
            <div className="px-4 py-2 border-b border-gray-800 flex flex-wrap gap-1.5 bg-gray-900/40">
              <span className="text-[11px] text-gray-500 mr-1">產業分布：</span>
              {industryStats.slice(0, 12).map((s) => (
                <span
                  key={s.industry}
                  title={`平均分數 ${s.avgScore.toFixed(1)}`}
                  className={clsx(
                    'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border',
                    s.passing > 0
                      ? 'bg-emerald-900/20 border-emerald-800 text-emerald-200'
                      : 'bg-gray-800 border-gray-700 text-gray-400'
                  )}
                >
                  {s.industry}
                  <span className="font-mono opacity-75">{s.passing}/{s.total}</span>
                </span>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-800 text-gray-400">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">#</th>
                  <th className="px-3 py-2 text-center font-medium"></th>
                  <th className="px-3 py-2 text-left font-medium">Ticker</th>
                  <th className="px-3 py-2 text-left font-medium">名稱</th>
                  <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" onClick={() => handleSortClick('close')}>收盤{sortIndicator('close')}</th>
                  {mode !== 'mean_reversion' && (
                    <>
                      <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" title="近 3 月平均月營收 YoY" onClick={() => handleSortClick('yoy3m')}>YoY 3M{sortIndicator('yoy3m')}</th>
                      <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" title="連續 YoY > 0 月數" onClick={() => handleSortClick('streak')}>連續{sortIndicator('streak')}</th>
                      <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" onClick={() => handleSortClick('r3m')}>3M{sortIndicator('r3m')}</th>
                      <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" onClick={() => handleSortClick('r6m')}>6M{sortIndicator('r6m')}</th>
                    </>
                  )}
                  {mode === 'mean_reversion' && (
                    <>
                      <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" title="14 日 RSI" onClick={() => handleSortClick('rsi')}>RSI(14){sortIndicator('rsi')}</th>
                      <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" title="價格在 Bollinger Band 中的位置（-1 = 下軌、+1 = 上軌）" onClick={() => handleSortClick('bb')}>BB 位置{sortIndicator('bb')}</th>
                      <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" onClick={() => handleSortClick('r3m')}>3M{sortIndicator('r3m')}</th>
                    </>
                  )}
                  <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" title="動能分數 — 看過去（已實現的營收 + 價格動能）" onClick={() => handleSortClick('score')}>
                    分數 <span className="text-[9px] text-gray-500 font-normal">(過去)</span>{sortIndicator('score')}
                  </th>
                  <th className="px-3 py-2 text-right font-medium cursor-pointer hover:text-pink-300 select-none" title="模型推估未來 1-3 月期望漲跌幅 — 訊號延伸推算，非預測。注意：分數高時這欄常出現負值（已漲多）" onClick={() => handleSortClick('forecast')}>
                    爆發力 (1-3M) <span className="text-[9px] text-gray-500 font-normal">(未來)</span>{sortIndicator('forecast')}
                  </th>
                  <th className="px-3 py-2 text-center font-medium">+</th>
                </tr>
              </thead>
              {!groupByIndustry && (
              <tbody>
                {visibleRows.map((r, i) => {
                  const inList = hasInWatchlist(r.ticker, r.ticker);
                  const trap = isOverheatedTrap(r);
                  return (
                    <tr key={r.ticker} className={clsx(
                      'border-t border-gray-800 text-gray-300 hover:bg-gray-800/50',
                      !r.passes && 'opacity-50',
                      trap && 'bg-amber-950/30'
                    )}>
                      <td className="px-3 py-2 text-gray-500 font-mono">{i + 1}</td>
                      <td className="px-3 py-2 text-center">
                        {trap ? (
                          <span title="分數高但爆發力為負且高信心 — 已漲多，模型預期回吐" className="text-amber-400">⚠️</span>
                        ) : r.passes ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400 inline" />
                        ) : (
                          <X className="w-3.5 h-3.5 text-gray-600 inline" />
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-pink-300">{r.ticker}</td>
                      <td className="px-3 py-2 text-gray-200">{r.name || '—'}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.latest_close ?? '—'}</td>
                      {mode !== 'mean_reversion' && (
                        <>
                          <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.revenue_yoy_3m))}>
                            {fmt(r.revenue_yoy_3m)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-gray-400">
                            {r.positive_yoy_streak}m
                          </td>
                          <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_3m))}>
                            {fmt(r.return_3m)}
                          </td>
                          <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_6m))}>
                            {fmt(r.return_6m)}
                          </td>
                        </>
                      )}
                      {mode === 'mean_reversion' && (
                        <>
                          <td className={clsx(
                            'px-3 py-2 text-right font-mono',
                            r.rsi_14 === null ? 'text-gray-500' :
                            r.rsi_14 < 30 ? 'text-emerald-300 font-bold' :
                            r.rsi_14 < 40 ? 'text-emerald-400' :
                            r.rsi_14 > 70 ? 'text-rose-400' : 'text-gray-300'
                          )}>
                            {r.rsi_14 !== null ? r.rsi_14.toFixed(1) : '—'}
                          </td>
                          <td className={clsx(
                            'px-3 py-2 text-right font-mono',
                            r.bb_position === null ? 'text-gray-500' :
                            r.bb_position < -1 ? 'text-emerald-300 font-bold' :
                            r.bb_position < -0.5 ? 'text-emerald-400' :
                            r.bb_position > 1 ? 'text-rose-300 font-bold' :
                            r.bb_position > 0.5 ? 'text-rose-400' : 'text-gray-300'
                          )}>
                            {r.bb_position !== null ? `${r.bb_position >= 0 ? '+' : ''}${r.bb_position.toFixed(2)}` : '—'}
                          </td>
                          <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_3m))}>
                            {fmt(r.return_3m)}
                          </td>
                        </>
                      )}
                      <td className="px-3 py-2 text-right font-mono font-bold text-pink-200">
                        {r.composite_score !== null ? r.composite_score.toFixed(1) : '—'}
                      </td>
                      {renderForecastCell(r)}
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() =>
                            addToWatchlist({
                              ticker: r.ticker,
                              company: r.name || r.ticker,
                              source: 'screener',
                            })
                          }
                          disabled={inList}
                          className={clsx(
                            'p-1 rounded transition-colors',
                            inList
                              ? 'text-yellow-400 cursor-default'
                              : 'text-gray-500 hover:text-yellow-300'
                          )}
                          title={inList ? '已收藏' : '加入自選股'}
                        >
                          <Star className={clsx('w-3 h-3', inList && 'fill-current')} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              )}
              {groupByIndustry && groupedRows && groupedRows.map(([industry, ind_rows]) => {
                const colCount = mode === 'mean_reversion' ? 11 : 12;
                const passingCount = ind_rows.filter((r) => r.passes).length;
                return (
                  <tbody key={industry}>
                    <tr className="bg-gray-800/70 border-t-2 border-pink-900/50">
                      <td colSpan={colCount} className="px-3 py-1.5 text-[11px] text-pink-300 font-semibold sticky">
                        ▸ {industry} <span className="text-gray-500 font-normal ml-2">{passingCount}/{ind_rows.length} 通過</span>
                      </td>
                    </tr>
                    {ind_rows.map((r, i) => {
                      const inList = hasInWatchlist(r.ticker, r.ticker);
                      const trap = isOverheatedTrap(r);
                      return (
                        <tr key={r.ticker} className={clsx(
                          'border-t border-gray-800 text-gray-300 hover:bg-gray-800/50',
                          !r.passes && 'opacity-50',
                          trap && 'bg-amber-950/30'
                        )}>
                          <td className="px-3 py-2 text-gray-500 font-mono">{i + 1}</td>
                          <td className="px-3 py-2 text-center">
                            {trap ? <span title="分數高但爆發力為負且高信心 — 已漲多，模型預期回吐" className="text-amber-400">⚠️</span> : r.passes ? <Check className="w-3.5 h-3.5 text-emerald-400 inline" /> : <X className="w-3.5 h-3.5 text-gray-600 inline" />}
                          </td>
                          <td className="px-3 py-2 font-mono text-pink-300">{r.ticker}</td>
                          <td className="px-3 py-2 text-gray-200">{r.name || '—'}</td>
                          <td className="px-3 py-2 text-right font-mono">{r.latest_close ?? '—'}</td>
                          {mode !== 'mean_reversion' && (
                            <>
                              <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.revenue_yoy_3m))}>{fmt(r.revenue_yoy_3m)}</td>
                              <td className="px-3 py-2 text-right font-mono text-gray-400">{r.positive_yoy_streak}m</td>
                              <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_3m))}>{fmt(r.return_3m)}</td>
                              <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_6m))}>{fmt(r.return_6m)}</td>
                            </>
                          )}
                          {mode === 'mean_reversion' && (
                            <>
                              <td className={clsx('px-3 py-2 text-right font-mono', r.rsi_14 === null ? 'text-gray-500' : r.rsi_14 < 30 ? 'text-emerald-300 font-bold' : r.rsi_14 < 40 ? 'text-emerald-400' : r.rsi_14 > 70 ? 'text-rose-400' : 'text-gray-300')}>{r.rsi_14 !== null ? r.rsi_14.toFixed(1) : '—'}</td>
                              <td className={clsx('px-3 py-2 text-right font-mono', r.bb_position === null ? 'text-gray-500' : r.bb_position < -1 ? 'text-emerald-300 font-bold' : r.bb_position < -0.5 ? 'text-emerald-400' : r.bb_position > 1 ? 'text-rose-300 font-bold' : r.bb_position > 0.5 ? 'text-rose-400' : 'text-gray-300')}>{r.bb_position !== null ? `${r.bb_position >= 0 ? '+' : ''}${r.bb_position.toFixed(2)}` : '—'}</td>
                              <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_3m))}>{fmt(r.return_3m)}</td>
                            </>
                          )}
                          <td className="px-3 py-2 text-right font-mono font-bold text-pink-200">{r.composite_score !== null ? r.composite_score.toFixed(1) : '—'}</td>
                          {renderForecastCell(r)}
                          <td className="px-3 py-2 text-center">
                            <button
                              onClick={() => addToWatchlist({ ticker: r.ticker, company: r.name || r.ticker, source: 'screener' })}
                              disabled={inList}
                              className={clsx('p-1 rounded transition-colors', inList ? 'text-yellow-400 cursor-default' : 'text-gray-500 hover:text-yellow-300')}
                              title={inList ? '已收藏' : '加入自選股'}
                            >
                              <Star className={clsx('w-3 h-3', inList && 'fill-current')} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                );
              })}
            </table>
          </div>

          <div className="px-4 py-2 border-t border-gray-800 text-[11px] text-gray-500 leading-relaxed">
            <div className="flex items-center gap-1.5 mb-1">
              <TrendingUp className="w-3 h-3 text-pink-400" />
              <span>
                <strong>分數計算</strong>：營收成長模式 = YoY 3M 平均；價格動能 = (3M+6M)/2；雙動能 = 0.6×YoY + 0.4×價格
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <BarChart3 className="w-3 h-3 text-pink-400" />
              <span>
                通過 = 同時滿足所有設定門檻；分數高代表動能強，仍需自行查證基本面與估值
              </span>
            </div>
            <div className="flex items-start gap-1.5 mt-1 text-amber-300/70">
              <span>⚠️</span>
              <span>
                <strong>爆發力 = 訊號延伸推算</strong>：將動能 / 超賣 / 營收成長等訊號，依歷史經驗合成「未來 1-3 月期望漲跌幅」與信心度（●●●＝高、●●○＝中、●○○＝低）。
                <strong className="text-amber-300">這不是預測</strong>，是把現在的訊號往前延伸的數學推算；hover 數字看推導理由與區間。
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { TrendingUp, Loader2, ArrowUpDown, Star } from 'lucide-react';
import clsx from 'clsx';
import { getMomentumRanking, MomentumRow } from '../../api/client';
import { useWatchlist } from './useWatchlist';

type SortKey = 'return_1m' | 'return_3m' | 'return_6m' | 'return_ytd';

export function MomentumPanel() {
  const [input, setInput] = useState('2330\n2317\n2454\naapl\nnvda\nmsft');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<MomentumRow[]>([]);
  const [sortBy, setSortBy] = useState<SortKey>('return_3m');

  const { entries: watchlist, add: addToWatchlist, has: hasInWatchlist } = useWatchlist();

  const handleRun = async () => {
    const tickers = input
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tickers.length === 0) {
      setError('請至少輸入一個 ticker');
      return;
    }
    if (tickers.length > 30) {
      setError('一次最多 30 檔');
      return;
    }
    setError(null);
    setLoading(true);
    setRows([]);
    try {
      const { rows: r } = await getMomentumRanking(tickers);
      setRows(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : '排行計算失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadFromWatchlist = () => {
    if (watchlist.length === 0) {
      setError('自選股為空，先去自選股頁加幾檔');
      return;
    }
    setInput(watchlist.map((e) => e.ticker || e.company).filter(Boolean).join('\n'));
  };

  const sorted = [...rows].sort((a, b) => {
    const va = a[sortBy];
    const vb = b[sortBy];
    if (va === null) return 1;
    if (vb === null) return -1;
    return vb - va; // descending
  });

  const fmt = (x: number | null) =>
    x === null ? '—' : `${x >= 0 ? '+' : ''}${x.toFixed(1)}%`;

  const colorClass = (x: number | null) => {
    if (x === null) return 'text-gray-500';
    if (x >= 20) return 'text-emerald-300 font-bold';
    if (x >= 0) return 'text-emerald-400';
    if (x >= -10) return 'text-rose-400';
    return 'text-rose-300 font-bold';
  };

  return (
    <div className="space-y-4">
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gray-200 mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-orange-400" />
          動能排行榜（Momentum Rankings）
        </h2>

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs text-gray-400">Tickers（每行一個，最多 30 檔）</label>
              <button
                onClick={handleLoadFromWatchlist}
                className="text-[11px] text-yellow-400 hover:text-yellow-300 underline underline-offset-2"
              >
                從自選股載入（{watchlist.length}）
              </button>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={5}
              placeholder="2330&#10;aapl&#10;nvda"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-orange-500 font-mono"
            />
            <div className="text-[11px] text-gray-500 mt-1">
              支援台股（4-6 位數字）+ 美股（字母）。資料源：FinMind / FMP。
            </div>
          </div>

          <button
            onClick={handleRun}
            disabled={loading}
            className="w-full px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
            計算動能排行
          </button>

          {error && (
            <div className="px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
              {error}
            </div>
          )}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
          <div className="px-4 py-2 border-b border-gray-800 flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-orange-300 flex-1">排行結果（依 {sortBy === 'return_1m' ? '1 個月' : sortBy === 'return_3m' ? '3 個月' : sortBy === 'return_6m' ? '6 個月' : 'YTD'} 報酬降序）</h3>
            <div className="flex items-center gap-1.5 text-xs">
              <ArrowUpDown className="w-3 h-3 text-gray-500" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-gray-300 focus:outline-none focus:border-orange-500"
              >
                <option value="return_1m">近 1 個月</option>
                <option value="return_3m">近 3 個月</option>
                <option value="return_6m">近 6 個月</option>
                <option value="return_ytd">YTD（年初至今）</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-800 text-gray-400">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">#</th>
                  <th className="px-3 py-2 text-left font-medium">Ticker</th>
                  <th className="px-3 py-2 text-left font-medium">市場</th>
                  <th className="px-3 py-2 text-right font-medium">收盤</th>
                  <th className="px-3 py-2 text-right font-medium">1M</th>
                  <th className="px-3 py-2 text-right font-medium">3M</th>
                  <th className="px-3 py-2 text-right font-medium">6M</th>
                  <th className="px-3 py-2 text-right font-medium">YTD</th>
                  <th className="px-3 py-2 text-center font-medium">+收藏</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((r, i) => {
                  const inList = hasInWatchlist(r.ticker, r.symbol);
                  return (
                    <tr key={r.ticker} className="border-t border-gray-800 text-gray-300 hover:bg-gray-800/50">
                      <td className="px-3 py-2 text-gray-500 font-mono">{i + 1}</td>
                      <td className="px-3 py-2 font-mono text-orange-300">{r.ticker}</td>
                      <td className="px-3 py-2 text-[10px] text-gray-500">{r.market}</td>
                      <td className="px-3 py-2 text-right font-mono">{r.latest_close ?? '—'}</td>
                      <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_1m))}>{fmt(r.return_1m)}</td>
                      <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_3m))}>{fmt(r.return_3m)}</td>
                      <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_6m))}>{fmt(r.return_6m)}</td>
                      <td className={clsx('px-3 py-2 text-right font-mono', colorClass(r.return_ytd))}>{fmt(r.return_ytd)}</td>
                      <td className="px-3 py-2 text-center">
                        <button
                          onClick={() => addToWatchlist({ ticker: r.ticker, company: r.symbol, source: 'manual' })}
                          disabled={inList}
                          className={clsx(
                            'p-1 rounded transition-colors',
                            inList ? 'text-yellow-400 cursor-default' : 'text-gray-500 hover:text-yellow-300'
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
            </table>
          </div>

          <div className="px-4 py-2 border-t border-gray-800 text-[11px] text-gray-500">
            動能 = 過去 N 個月收盤價變化。歷史不代表未來；連續多週期都正向且強的，通常是真趨勢。
          </div>
        </div>
      )}
    </div>
  );
}

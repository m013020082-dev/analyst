import { useState } from 'react';
import { GitCompareArrows, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { getPairAnalysis, PairAnalysis } from '../../api/client';

const CHART_W = 600;
const CHART_H = 160;
const PAD_L = 36;
const PAD_R = 8;
const PAD_T = 8;
const PAD_B = 18;

function ZscoreChart({ result }: { result: PairAnalysis }) {
  const series = result.series;
  if (series.length === 0) return null;
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xStep = series.length > 1 ? innerW / (series.length - 1) : 0;
  const yMin = -3;
  const yMax = 3;
  const yScale = (v: number) => PAD_T + innerH - ((Math.max(yMin, Math.min(yMax, v)) - yMin) / (yMax - yMin)) * innerH;
  const path = series
    .map((s, i) => `${i === 0 ? 'M' : 'L'}${(PAD_L + i * xStep).toFixed(2)},${yScale(s.zscore).toFixed(2)}`)
    .join(' ');
  const dateLabels = [
    series[0].date,
    series[Math.floor(series.length / 2)].date,
    series[series.length - 1].date,
  ];
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
      <div className="text-xs font-semibold text-gray-300 mb-1">Spread Z-score 走勢</div>
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none" className="w-full" style={{ height: CHART_H }}>
        {/* Threshold lines at ±2 */}
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yScale(2)} y2={yScale(2)} stroke="#f43f5e" strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yScale(-2)} y2={yScale(-2)} stroke="#10b981" strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yScale(0)} y2={yScale(0)} className="stroke-gray-700" strokeWidth={1} />
        {/* Y axis labels */}
        {[-2, 0, 2].map((y) => (
          <text key={y} x={PAD_L - 4} y={yScale(y) + 3} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
            {y >= 0 ? `+${y}` : y}
          </text>
        ))}
        {/* Z-score line */}
        <path d={path} fill="none" stroke="#fb923c" strokeWidth={1.5} />
        {/* Date ticks */}
        {dateLabels.map((d, i) => (
          <text key={d} x={PAD_L + (i / 2) * innerW} y={CHART_H - 4} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} className="fill-gray-500" style={{ fontSize: 10 }}>
            {d}
          </text>
        ))}
      </svg>
      <div className="flex flex-wrap gap-3 text-[10px] text-gray-500 mt-1 px-2">
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-0.5 bg-orange-400" />
          Z-score
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 border-t border-dashed border-rose-400" />
          +2 上閾值
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 border-t border-dashed border-emerald-400" />
          -2 下閾值
        </span>
      </div>
    </div>
  );
}

export function PairTradingPanel() {
  const [tickerA, setTickerA] = useState('2330');
  const [tickerB, setTickerB] = useState('2454');
  const [days, setDays] = useState(365);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PairAnalysis | null>(null);

  const handleRun = async () => {
    if (!tickerA.trim() || !tickerB.trim()) {
      setError('A 與 B 都要填');
      return;
    }
    setError(null);
    setLoading(true);
    setResult(null);
    try {
      const { result: r } = await getPairAnalysis(tickerA.trim(), tickerB.trim(), days);
      if (r.error) {
        setError(r.error);
      } else {
        setResult(r);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '配對分析失敗');
    } finally {
      setLoading(false);
    }
  };

  const signalLabel = (s: PairAnalysis['signal']) => {
    if (s === 'short_a_long_b') return { text: '訊號：A 偏貴 → 做空 A、做多 B', color: 'bg-rose-700/40 text-rose-100 border-rose-700' };
    if (s === 'long_a_short_b') return { text: '訊號：A 偏便宜 → 做多 A、做空 B', color: 'bg-emerald-700/40 text-emerald-100 border-emerald-700' };
    return { text: '訊號：中性（|Z| < 2，未到進場閾值）', color: 'bg-gray-700/40 text-gray-200 border-gray-700' };
  };

  return (
    <div className="space-y-4">
      <div className="bg-blue-900/10 border border-blue-900 rounded-lg p-3 text-xs text-blue-200">
        <strong className="font-semibold">📐 統計套利說明：</strong>
        對相關性高的兩檔股票，計算對沖比 β 與 spread = log(A) − β × log(B)。當 spread 的 Z-score 偏離 0 兩倍標準差時，假設它會回歸均值。
        高相關性同產業股票最適合（例：2330 vs 2454、AAPL vs MSFT）。
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gray-200 mb-3 flex items-center gap-2">
          <GitCompareArrows className="w-4 h-4 text-violet-400" />
          配對交易分析（Pair Trading）
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">股票 A</label>
            <input
              value={tickerA}
              onChange={(e) => setTickerA(e.target.value)}
              placeholder="例：2330"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-violet-500 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">股票 B</label>
            <input
              value={tickerB}
              onChange={(e) => setTickerB(e.target.value)}
              placeholder="例：2454"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-violet-500 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">回溯期間</label>
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-violet-500"
            >
              <option value={180}>半年</option>
              <option value={365}>1 年</option>
              <option value={730}>2 年</option>
            </select>
          </div>
        </div>

        <button
          onClick={handleRun}
          disabled={loading}
          className="mt-3 w-full px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompareArrows className="w-4 h-4" />}
          分析配對
        </button>

        {error && (
          <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-3">
          {/* Signal banner */}
          <div className={clsx('px-4 py-3 rounded border text-sm font-semibold', signalLabel(result.signal).color)}>
            {signalLabel(result.signal).text}
            {result.spread_zscore_now !== null && (
              <span className="ml-3 text-xs font-mono opacity-80">
                當前 Z = {result.spread_zscore_now >= 0 ? '+' : ''}
                {result.spread_zscore_now.toFixed(2)}
              </span>
            )}
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-gray-900 border border-gray-800 rounded p-3">
              <div className="text-[10px] text-gray-500 mb-1">相關係數</div>
              <div className={clsx(
                'text-lg font-bold tabular-nums',
                result.correlation === null ? 'text-gray-500' :
                result.correlation > 0.7 ? 'text-emerald-300' :
                result.correlation > 0.4 ? 'text-amber-300' : 'text-rose-300'
              )}>
                {result.correlation !== null ? result.correlation.toFixed(3) : '—'}
              </div>
              <div className="text-[10px] text-gray-600 mt-0.5">
                {result.correlation !== null && result.correlation > 0.7 ? '高度相關，適合配對' : result.correlation !== null && result.correlation > 0.4 ? '中度相關' : '低相關，配對效果有限'}
              </div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded p-3">
              <div className="text-[10px] text-gray-500 mb-1">對沖比 β</div>
              <div className="text-lg font-bold text-violet-300 tabular-nums">
                {result.hedge_ratio !== null ? result.hedge_ratio.toFixed(3) : '—'}
              </div>
              <div className="text-[10px] text-gray-600 mt-0.5">A 對 B 的回歸斜率</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded p-3">
              <div className="text-[10px] text-gray-500 mb-1">Spread 標準差</div>
              <div className="text-lg font-bold text-gray-200 tabular-nums">
                {result.spread_std.toFixed(4)}
              </div>
              <div className="text-[10px] text-gray-600 mt-0.5">log scale</div>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded p-3">
              <div className="text-[10px] text-gray-500 mb-1">對齊資料筆數</div>
              <div className="text-lg font-bold text-gray-200 tabular-nums">{result.count}</div>
              <div className="text-[10px] text-gray-600 mt-0.5">共同交易日</div>
            </div>
          </div>

          {/* Z-score chart */}
          <ZscoreChart result={result} />

          {/* Latest 10 days table */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 text-xs font-semibold text-gray-400">最近 10 筆</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-800 text-gray-400">
                  <tr>
                    <th className="px-3 py-1.5 text-left font-medium">日期</th>
                    <th className="px-3 py-1.5 text-right font-medium">{result.ticker_a}</th>
                    <th className="px-3 py-1.5 text-right font-medium">{result.ticker_b}</th>
                    <th className="px-3 py-1.5 text-right font-medium">Spread</th>
                    <th className="px-3 py-1.5 text-right font-medium">Z-score</th>
                  </tr>
                </thead>
                <tbody>
                  {result.series.slice(-10).reverse().map((s) => (
                    <tr key={s.date} className="border-t border-gray-800 text-gray-300 hover:bg-gray-800/40">
                      <td className="px-3 py-1.5 font-mono text-gray-400">{s.date}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{s.close_a}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{s.close_b}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{s.spread.toFixed(4)}</td>
                      <td className={clsx(
                        'px-3 py-1.5 text-right font-mono font-bold',
                        s.zscore > 2 ? 'text-rose-300' :
                        s.zscore < -2 ? 'text-emerald-300' :
                        'text-gray-300'
                      )}>
                        {s.zscore >= 0 ? '+' : ''}{s.zscore.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="text-[11px] text-gray-500 px-1">
            <strong>讀法：</strong>當 Z-score 越過 ±2 時可能進場（做多便宜的、做空昂貴的），回到 0 附近平倉。
            <strong> 風險提醒：</strong>配對交易仰賴均值回歸假設；如果兩檔基本面實際發生分化（例如其中一家獲利下修），spread 可能不會回歸而持續擴大。執行前需確認兩檔在同產業且基本面相近。
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { BarChart3, Loader2, FileSpreadsheet, Eye, ChevronDown, ChevronUp, Download } from 'lucide-react';
import { computeTechnicalIndicators, fetchPrices, TechnicalIndicatorResult } from '../../api/client';
import { ExportButtons } from './ExportButtons';
import { indicatorsToMarkdown } from './exportUtils';

const CHART_W = 600;
const CHART_H = 140;
const PAD_L = 36;
const PAD_R = 8;
const PAD_T = 8;
const PAD_B = 18;

function extent(values: (number | null)[]): [number, number] {
  let mn = Infinity;
  let mx = -Infinity;
  for (const v of values) {
    if (v === null || !Number.isFinite(v)) continue;
    if (v < mn) mn = v;
    if (v > mx) mx = v;
  }
  if (!Number.isFinite(mn) || !Number.isFinite(mx)) return [0, 1];
  if (mn === mx) {
    const pad = Math.abs(mn) * 0.05 || 1;
    return [mn - pad, mx + pad];
  }
  return [mn, mx];
}

function buildPath(values: (number | null)[], yMin: number, yMax: number): string {
  const n = values.length;
  if (n === 0) return '';
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xStep = n > 1 ? innerW / (n - 1) : 0;
  const yScale = (v: number) => PAD_T + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
  let d = '';
  let pen = false;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (v === null || !Number.isFinite(v)) {
      pen = false;
      continue;
    }
    const x = PAD_L + i * xStep;
    const y = yScale(v);
    d += `${pen ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)} `;
    pen = true;
  }
  return d.trim();
}

function xTicks(dates: string[], count = 5): { x: number; label: string }[] {
  const n = dates.length;
  if (n === 0) return [];
  const innerW = CHART_W - PAD_L - PAD_R;
  const xStep = n > 1 ? innerW / (n - 1) : 0;
  const ticks: { x: number; label: string }[] = [];
  const k = Math.min(count, n);
  for (let i = 0; i < k; i++) {
    const idx = k === 1 ? 0 : Math.round((i * (n - 1)) / (k - 1));
    ticks.push({ x: PAD_L + idx * xStep, label: dates[idx] });
  }
  return ticks;
}

function yTicks(yMin: number, yMax: number, count = 4): { y: number; label: string }[] {
  const innerH = CHART_H - PAD_T - PAD_B;
  const ticks: { y: number; label: string }[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const v = yMin + t * (yMax - yMin);
    const y = PAD_T + innerH - t * innerH;
    ticks.push({ y, label: v.toFixed(Math.abs(v) < 10 ? 2 : 1) });
  }
  return ticks;
}

interface ChartFrameProps {
  title: string;
  yMin: number;
  yMax: number;
  dates: string[];
  children: React.ReactNode;
  yLabelDigits?: number;
}

function ChartFrame({ title, yMin, yMax, dates, children, yLabelDigits }: ChartFrameProps) {
  const yt = yTicks(yMin, yMax).map((t) => ({
    ...t,
    label: yLabelDigits !== undefined
      ? (yMin + ((CHART_H - PAD_B - t.y) / (CHART_H - PAD_T - PAD_B)) * (yMax - yMin)).toFixed(yLabelDigits)
      : t.label,
  }));
  const xt = xTicks(dates);
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
      <div className="text-xs font-semibold text-gray-300 mb-1">{title}</div>
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none" className="w-full" style={{ height: CHART_H }}>
        {yt.map((t, i) => (
          <g key={`y${i}`}>
            <line x1={PAD_L} x2={CHART_W - PAD_R} y1={t.y} y2={t.y} className="stroke-gray-800" strokeWidth={1} />
            <text x={PAD_L - 4} y={t.y + 3} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
              {t.label}
            </text>
          </g>
        ))}
        {children}
        {xt.map((t, i) => (
          <text key={`x${i}`} x={t.x} y={CHART_H - 4} textAnchor="middle" className="fill-gray-500" style={{ fontSize: 10 }}>
            {t.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

function PriceChart({ result }: { result: TechnicalIndicatorResult }) {
  const all: (number | null)[] = [
    ...result.closes,
    ...result.ma.ma5,
    ...result.ma.ma20,
    ...result.ma.ma60,
  ];
  const [yMin, yMax] = extent(all);
  return (
    <ChartFrame title="價格 + MA5 / MA20 / MA60" yMin={yMin} yMax={yMax} dates={result.dates}>
      <path d={buildPath(result.closes as (number | null)[], yMin, yMax)} fill="none" stroke="#e5e7eb" strokeWidth={1.5} />
      <path d={buildPath(result.ma.ma5, yMin, yMax)} fill="none" stroke="#fb923c" strokeWidth={1.25} />
      <path d={buildPath(result.ma.ma20, yMin, yMax)} fill="none" stroke="#22d3ee" strokeWidth={1.25} />
      <path d={buildPath(result.ma.ma60, yMin, yMax)} fill="none" stroke="#a855f7" strokeWidth={1.25} />
    </ChartFrame>
  );
}

function RsiChart({ result }: { result: TechnicalIndicatorResult }) {
  const yMin = 0;
  const yMax = 100;
  const innerH = CHART_H - PAD_T - PAD_B;
  const yScale = (v: number) => PAD_T + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
  return (
    <ChartFrame title="RSI(14)" yMin={yMin} yMax={yMax} dates={result.dates}>
      <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yScale(70)} y2={yScale(70)} stroke="#f43f5e" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
      <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yScale(30)} y2={yScale(30)} stroke="#10b981" strokeWidth={1} strokeDasharray="3 3" opacity={0.6} />
      <path d={buildPath(result.rsi14, yMin, yMax)} fill="none" stroke="#fbbf24" strokeWidth={1.5} />
    </ChartFrame>
  );
}

function MacdChart({ result }: { result: TechnicalIndicatorResult }) {
  const all: (number | null)[] = [
    ...result.macd.macd_line,
    ...result.macd.signal_line,
    ...result.macd.histogram,
  ];
  let [yMin, yMax] = extent(all);
  if (yMin > 0) yMin = 0;
  if (yMax < 0) yMax = 0;
  const n = result.macd.histogram.length;
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xStep = n > 1 ? innerW / (n - 1) : 0;
  const yScale = (v: number) => PAD_T + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
  const zeroY = yScale(0);
  const barW = Math.max(1, xStep * 0.7);
  return (
    <ChartFrame title="MACD" yMin={yMin} yMax={yMax} dates={result.dates} yLabelDigits={2}>
      <line x1={PAD_L} x2={CHART_W - PAD_R} y1={zeroY} y2={zeroY} className="stroke-gray-700" strokeWidth={1} />
      {result.macd.histogram.map((h, i) => {
        if (h === null || !Number.isFinite(h)) return null;
        const x = PAD_L + i * xStep - barW / 2;
        const y = h >= 0 ? yScale(h) : zeroY;
        const height = Math.abs(yScale(h) - zeroY);
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={barW}
            height={height}
            fill={h >= 0 ? '#10b981' : '#f43f5e'}
            opacity={0.7}
          />
        );
      })}
      <path d={buildPath(result.macd.macd_line, yMin, yMax)} fill="none" stroke="#22d3ee" strokeWidth={1.25} />
      <path d={buildPath(result.macd.signal_line, yMin, yMax)} fill="none" stroke="#fb923c" strokeWidth={1.25} />
    </ChartFrame>
  );
}

const VOL_H = 80;

function VolumeChart({ result }: { result: TechnicalIndicatorResult }) {
  const hasAny = result.volumes.some((v) => v !== null && v > 0);
  if (!hasAny) return null;
  const n = result.volumes.length;
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = VOL_H - PAD_T - PAD_B;
  const xStep = n > 1 ? innerW / (n - 1) : 0;
  let vMax = 0;
  for (const v of result.volumes) if (v !== null && v > vMax) vMax = v;
  if (vMax <= 0) vMax = 1;
  const yScale = (v: number) => PAD_T + innerH - (v / vMax) * innerH;
  const baseY = PAD_T + innerH;
  const barW = Math.max(1, xStep * 0.7);
  const xt = xTicks(result.dates);
  const formatVol = (v: number) => {
    if (v >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
    return `${v}`;
  };
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
      <div className="text-xs font-semibold text-gray-300 mb-1">成交量</div>
      <svg viewBox={`0 0 ${CHART_W} ${VOL_H}`} preserveAspectRatio="none" className="w-full" style={{ height: VOL_H }}>
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={baseY} y2={baseY} className="stroke-gray-800" strokeWidth={1} />
        <text x={PAD_L - 4} y={PAD_T + 8} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
          {formatVol(vMax)}
        </text>
        <text x={PAD_L - 4} y={baseY + 3} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
          0
        </text>
        {result.volumes.map((v, i) => {
          if (v === null || v <= 0) return null;
          const x = PAD_L + i * xStep - barW / 2;
          const y = yScale(v);
          const height = Math.max(1, baseY - y);
          const prev = result.closes[i - 1];
          const cur = result.closes[i];
          let color = '#9ca3af';
          if (i > 0 && Number.isFinite(prev) && Number.isFinite(cur)) {
            if (cur > prev) color = '#10b981';
            else if (cur < prev) color = '#f43f5e';
          }
          return <rect key={i} x={x} y={y} width={barW} height={height} fill={color} opacity={0.65} />;
        })}
        {xt.map((t, i) => (
          <text key={`x${i}`} x={t.x} y={VOL_H - 4} textAnchor="middle" className="fill-gray-500" style={{ fontSize: 10 }}>
            {t.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

function ChartLegend() {
  const items: { label: string; color: string }[] = [
    { label: '收盤', color: '#e5e7eb' },
    { label: 'MA5', color: '#fb923c' },
    { label: 'MA20', color: '#22d3ee' },
    { label: 'MA60', color: '#a855f7' },
  ];
  return (
    <div className="flex flex-wrap gap-3 text-[10px] text-gray-400 px-3 pb-2">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-1">
          <span className="inline-block w-3 h-0.5" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

const SAMPLE_CSV = `date,close
2024-01-02,100.0
2024-01-03,101.2
2024-01-04,99.8
...（請貼上你的歷史價格資料）`;

function fmt(n: number | null, digits = 2): string {
  return n === null ? '—' : n.toFixed(digits);
}

interface TechnicalIndicatorsPanelProps {
  pendingTicker?: string | null;
  onPendingConsumed?: () => void;
}

export function TechnicalIndicatorsPanel({
  pendingTicker,
  onPendingConsumed,
}: TechnicalIndicatorsPanelProps = {}) {
  const [csv, setCsv] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TechnicalIndicatorResult | null>(null);
  const [showCharts, setShowCharts] = useState(true);
  const [ticker, setTicker] = useState('');
  const [days, setDays] = useState(365);
  const [fetching, setFetching] = useState(false);
  const [fetchedSymbol, setFetchedSymbol] = useState<string | null>(null);

  const runFetch = async (targetTicker: string, targetDays: number, autoCompute = true) => {
    const t = targetTicker.trim();
    if (!t) {
      setError('請輸入 ticker（例：aapl.us、2330、tsla）');
      return;
    }
    setError(null);
    setFetching(true);
    setFetchedSymbol(null);
    try {
      const { csv: fetchedCsv, symbol, count } = await fetchPrices(t, targetDays);
      setCsv(fetchedCsv);
      setFetchedSymbol(`${symbol} · ${count} 筆`);
      if (autoCompute) {
        const { result: r } = await computeTechnicalIndicators(fetchedCsv);
        setResult(r);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '抓取失敗');
    } finally {
      setFetching(false);
    }
  };

  const handleFetch = (autoCompute = true) => runFetch(ticker, days, autoCompute);

  useEffect(() => {
    if (pendingTicker) {
      setTicker(pendingTicker);
      runFetch(pendingTicker, days, true);
      onPendingConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingTicker]);

  const handleCompute = async () => {
    if (!csv.trim()) {
      setError('請貼上 CSV 或輸入 ticker 抓取');
      return;
    }
    setError(null);
    setLoading(true);
    setResult(null);
    try {
      const { result: r } = await computeTechnicalIndicators(csv);
      setResult(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : '計算失敗');
    } finally {
      setLoading(false);
    }
  };

  const tableRows = result
    ? Array.from({ length: Math.min(result.count, 20) }, (_, i) => {
        const idx = result.count - 1 - i;
        return {
          date: result.dates[idx],
          close: result.closes[idx],
          ma5: result.ma.ma5[idx],
          ma20: result.ma.ma20[idx],
          ma60: result.ma.ma60[idx],
          rsi: result.rsi14[idx],
          macd: result.macd.macd_line[idx],
          signal: result.macd.signal_line[idx],
          hist: result.macd.histogram[idx],
        };
      })
    : [];

  return (
    <div className="space-y-4">
      <div className="bg-cyan-900/10 border border-cyan-900 rounded-lg p-3 text-xs text-cyan-200">
        <strong className="font-semibold">📊 本地計算：</strong>
        所有指標皆在後端用純函式計算（MA、RSI、MACD），不呼叫外部 API、不送 AI。
        貼上「日期,收盤」格式的 CSV 即可。資料至少 30 筆，建議 100 筆以上。
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gray-200 mb-3 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-cyan-400" />
          技術指標計算
        </h2>

        <div className="space-y-3">
          <div className="bg-gray-800/50 border border-gray-700 rounded p-3 space-y-2">
            <label className="block text-xs text-gray-400 flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              自動抓取（透過 stooq.com）
            </label>
            <div className="flex gap-2 flex-wrap">
              <input
                value={ticker}
                onChange={(e) => setTicker(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleFetch()}
                placeholder="2330 / aapl / BTC / ETHUSDT"
                className="flex-1 min-w-[120px] px-3 py-1.5 bg-gray-900 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-cyan-500"
              />
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="px-2 py-1.5 bg-gray-900 border border-gray-700 rounded text-xs text-gray-200 focus:outline-none focus:border-cyan-500"
              >
                <option value={180}>半年</option>
                <option value={365}>1 年</option>
                <option value={730}>2 年</option>
                <option value={1825}>5 年</option>
              </select>
              <button
                onClick={() => handleFetch()}
                disabled={fetching}
                className="px-3 py-1.5 bg-cyan-700 hover:bg-cyan-600 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-xs font-medium rounded flex items-center gap-1.5"
              >
                {fetching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                抓取並計算
              </button>
            </div>
            <div className="text-[10px] text-gray-500 leading-relaxed">
              代碼自動偵測：4-6 數字 → 台股 (FinMind)；字母 → 美股 (FMP)；BTC/ETH/...USDT → 加密幣 (Binance)。
              {fetchedSymbol && <span className="ml-2 text-cyan-400">✓ 已載入 {fetchedSymbol}</span>}
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV 資料（日期,收盤）
            </label>
            <textarea
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              placeholder={SAMPLE_CSV}
              rows={8}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-cyan-500 font-mono"
            />
          </div>

          <button
            onClick={handleCompute}
            disabled={loading}
            className="w-full px-4 py-2 bg-cyan-600 hover:bg-cyan-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BarChart3 className="w-4 h-4" />}
            計算指標
          </button>
        </div>

        {error && (
          <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-3">
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-semibold text-cyan-400">計算結果</h3>
                <span className="text-xs text-gray-500">
                  {result.count} 筆 · {result.date_range.start} ~ {result.date_range.end}
                </span>
              </div>
              <ExportButtons
                markdown={indicatorsToMarkdown(result)}
                filename={`indicators-${result.date_range.end}`}
              />
            </div>

            <h4 className="text-xs font-semibold text-amber-400 mb-2 flex items-center gap-1.5">
              <Eye className="w-3.5 h-3.5" />
              當前狀態觀察
            </h4>
            <ul className="space-y-1">
              {result.observations.map((o, i) => (
                <li key={i} className="text-xs text-gray-300 flex gap-2">
                  <span className="text-amber-500 flex-shrink-0">▸</span>
                  <span>{o}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg">
            <button
              onClick={() => setShowCharts((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-2 text-xs font-semibold text-gray-300 hover:bg-gray-800/50 transition-colors"
            >
              <span className="flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                圖表視覺化
              </span>
              {showCharts ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showCharts && (
              <div className="px-3 pb-3 space-y-3 border-t border-gray-800 pt-3">
                <PriceChart result={result} />
                <ChartLegend />
                <VolumeChart result={result} />
                <RsiChart result={result} />
                <MacdChart result={result} />
              </div>
            )}
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 text-xs font-semibold text-gray-400">
              最近 {tableRows.length} 筆指標數值
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-800 text-gray-400">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium">日期</th>
                    <th className="px-2 py-1.5 text-right font-medium">收盤</th>
                    <th className="px-2 py-1.5 text-right font-medium">MA5</th>
                    <th className="px-2 py-1.5 text-right font-medium">MA20</th>
                    <th className="px-2 py-1.5 text-right font-medium">MA60</th>
                    <th className="px-2 py-1.5 text-right font-medium">RSI14</th>
                    <th className="px-2 py-1.5 text-right font-medium">MACD</th>
                    <th className="px-2 py-1.5 text-right font-medium">Signal</th>
                    <th className="px-2 py-1.5 text-right font-medium">Hist</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((r, i) => (
                    <tr key={i} className="border-t border-gray-800 text-gray-300 hover:bg-gray-800/50">
                      <td className="px-2 py-1.5 font-mono text-gray-400">{r.date}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmt(r.close)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmt(r.ma5)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmt(r.ma20)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmt(r.ma60)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmt(r.rsi, 1)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmt(r.macd, 3)}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{fmt(r.signal, 3)}</td>
                      <td className={`px-2 py-1.5 text-right font-mono ${
                        r.hist === null ? '' : r.hist > 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}>{fmt(r.hist, 3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

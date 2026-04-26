import { useEffect, useState } from 'react';
import { LineChart, Loader2, ArrowDownToLine, ArrowUpFromLine, Scale, Target, AlertTriangle, Database, FileCode2, Link2, Zap } from 'lucide-react';
import clsx from 'clsx';
import { getBacktestPlan, BacktestPlanResult, runQuickBacktest, QuickBacktestResult, BacktestStrategy } from '../../api/client';
import { ExportButtons } from './ExportButtons';
import { backtestToMarkdown, backtestToPython, downloadPython } from './exportUtils';
import { useAnalysisHistory } from './useAnalysisHistory';
import { HistoryDropdown } from './HistoryDropdown';
import { AnalysisSkeleton } from './AnalysisSkeleton';
import { copyShareUrl, writeStocksHash } from './stocksUrlState';

const PRESET_STRATEGIES = [
  '營收月增率連續 3 個月 > 20% 且本益比 < 歷史 30 分位 → 進場',
  '黃金交叉（MA20 > MA60）+ RSI < 70 → 進場；死亡交叉 → 出場',
  '財報公佈後 EPS 超預期 5% 以上 → 隔日進場，持有 60 天',
  '產業 Capex 年增率轉正 + 庫存月數下降 → 進場',
];

interface BacktestPlanPanelProps {
  pendingQuery?: { strategy: string; market?: string; period?: string } | null;
  onPendingConsumed?: () => void;
}

export function BacktestPlanPanel({ pendingQuery, onPendingConsumed }: BacktestPlanPanelProps = {}) {
  const [strategy, setStrategy] = useState('');
  const [market, setMarket] = useState('台股 / 美股');
  const [period, setPeriod] = useState('近 10 年');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestPlanResult | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  const { history, save, remove, clear, updateNote } = useAnalysisHistory<BacktestPlanResult>({
    key: 'stock_history_backtest',
    makeLabel: (r) => `${r.strategy.slice(0, 30)}${r.strategy.length > 30 ? '…' : ''} · ${r.market}`,
  });

  // ─── 簡易回測 state ───
  const [qbTicker, setQbTicker] = useState('2330');
  const [qbStrategy, setQbStrategy] = useState<BacktestStrategy>('sma_cross');
  const [qbDays, setQbDays] = useState(730);
  const [qbLoading, setQbLoading] = useState(false);
  const [qbResult, setQbResult] = useState<QuickBacktestResult | null>(null);
  const [qbError, setQbError] = useState<string | null>(null);

  const handleQuickBacktest = async () => {
    if (!qbTicker.trim()) {
      setQbError('請輸入 ticker');
      return;
    }
    setQbError(null);
    setQbLoading(true);
    setQbResult(null);
    try {
      const { result: r } = await runQuickBacktest({
        ticker: qbTicker.trim(),
        strategy: qbStrategy,
        days: qbDays,
      });
      if (r.error) setQbError(r.error);
      else setQbResult(r);
    } catch (err) {
      setQbError(err instanceof Error ? err.message : '回測失敗');
    } finally {
      setQbLoading(false);
    }
  };

  const runAnalysis = async (target: string, targetMarket: string, targetPeriod: string) => {
    if (!target.trim()) {
      setError('請輸入策略描述');
      return;
    }
    setError(null);
    setLoading(true);
    setResult(null);
    try {
      const { result: r } = await getBacktestPlan({
        strategy: target,
        market: targetMarket,
        period: targetPeriod,
      });
      setResult(r);
      save(r);
      writeStocksHash('backtest', { strategy: r.strategy, market: r.market, period: r.period });
    } catch (err) {
      setError(err instanceof Error ? err.message : '失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = async (preset?: string) => {
    if (preset) setStrategy(preset);
    await runAnalysis((preset || strategy).trim(), market, period);
  };

  useEffect(() => {
    if (pendingQuery && pendingQuery.strategy) {
      const m = pendingQuery.market || market;
      const p = pendingQuery.period || period;
      setStrategy(pendingQuery.strategy);
      if (pendingQuery.market) setMarket(pendingQuery.market);
      if (pendingQuery.period) setPeriod(pendingQuery.period);
      runAnalysis(pendingQuery.strategy, m, p);
      onPendingConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuery]);

  const handleCopyLink = async () => {
    if (!result) return;
    const ok = await copyShareUrl('backtest', {
      strategy: result.strategy,
      market: result.market,
      period: result.period,
    });
    if (ok) {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1500);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-blue-900/10 border border-blue-900 rounded-lg p-3 text-xs text-blue-200">
        <strong className="font-semibold">💡 說明：</strong>
        本工具<strong>不執行</strong>實際回測，僅幫你把自然語言策略轉成可程式化的回測計畫。實際回測需要歷史資料 + Python/R 等工具自行執行。
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
            <LineChart className="w-4 h-4 text-blue-400" />
            策略回測框架
          </h2>
          <HistoryDropdown
            history={history}
            onRestore={(e) => {
              setStrategy(e.result.strategy);
              setMarket(e.result.market);
              setPeriod(e.result.period);
              setResult(e.result);
              setError(null);
            }}
            onRemove={remove}
            onClear={clear}
            onUpdateNote={updateNote}
            accentClass="text-blue-400"
          />
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">策略描述</label>
            <textarea
              value={strategy}
              onChange={(e) => setStrategy(e.target.value)}
              placeholder="用自然語言描述你的策略邏輯..."
              rows={3}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">市場</label>
              <input
                value={market}
                onChange={(e) => setMarket(e.target.value)}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">回測期間</label>
              <input
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <div className="text-xs text-gray-500 mb-2">範例策略：</div>
            <div className="space-y-1">
              {PRESET_STRATEGIES.map((p) => (
                <button
                  key={p}
                  onClick={() => handleAnalyze(p)}
                  disabled={loading}
                  className="block w-full text-left px-2.5 py-1.5 text-xs text-gray-400 bg-gray-800 hover:bg-gray-700 hover:text-gray-200 disabled:opacity-50 rounded border border-gray-700 transition-colors"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={() => handleAnalyze()}
            disabled={loading}
            className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LineChart className="w-4 h-4" />}
            產生回測計畫
          </button>
        </div>

        {error && (
          <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
            {error}
          </div>
        )}
      </div>

      {loading && !result && <AnalysisSkeleton variant="backtest" />}

      {result && (
        <div className="space-y-3">
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-2 gap-3 flex-wrap">
              <h4 className="text-xs font-semibold text-blue-400">訊號定義</h4>
              <div className="flex items-center gap-2">
                <ExportButtons
                  markdown={backtestToMarkdown(result)}
                  filename={`backtest-${result.market.replace(/[\/\s]/g, '-')}`}
                />
                <button
                  onClick={() =>
                    downloadPython(
                      backtestToPython(result),
                      `backtest-${result.market.replace(/[\/\s]/g, '-')}-${new Date().toISOString().slice(0, 10)}`
                    )
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-blue-300 hover:text-blue-200 bg-blue-900/30 hover:bg-blue-900/50 rounded border border-blue-800 transition-colors"
                  title="下載可執行的 Python 回測骨架"
                >
                  <FileCode2 className="w-3 h-3" />
                  下載 Python 骨架
                </button>
                <button
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-blue-300 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
                  title="複製可分享的連結"
                >
                  <Link2 className="w-3 h-3" />
                  {shareCopied ? '已複製連結' : '複製連結'}
                </button>
              </div>
            </div>
            <p className="text-sm text-gray-300 leading-relaxed">{result.signal_definition}</p>
            <div className="mt-2 text-xs text-gray-500">
              市場：{result.market} · 期間：{result.period}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-emerald-400 mb-2 flex items-center gap-1.5">
                <ArrowDownToLine className="w-3.5 h-3.5" />
                進場規則
              </h4>
              <ul className="space-y-1">
                {result.entry_rules.map((r, i) => (
                  <li key={i} className="text-xs text-gray-300 flex gap-2">
                    <span className="text-emerald-500 flex-shrink-0">{i + 1}.</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <h4 className="text-xs font-semibold text-rose-400 mb-2 flex items-center gap-1.5">
                <ArrowUpFromLine className="w-3.5 h-3.5" />
                出場規則
              </h4>
              <ul className="space-y-1">
                {result.exit_rules.map((r, i) => (
                  <li key={i} className="text-xs text-gray-300 flex gap-2">
                    <span className="text-rose-500 flex-shrink-0">{i + 1}.</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-amber-400 mb-2 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" />
              部位規模
            </h4>
            <p className="text-sm text-gray-300">{result.position_sizing}</p>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-sky-400 mb-3 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" />
              評估指標
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {result.metrics_to_track.map((m, i) => (
                <div key={i} className="bg-gray-800 rounded p-2 border border-gray-700 flex items-baseline gap-2">
                  <span className="font-mono text-xs text-sky-300 flex-shrink-0">{m.metric}</span>
                  <span className="text-xs text-gray-400">{m.meaning}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-amber-900/10 border border-amber-900 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-amber-400 mb-2 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              常見偏誤與避免方式
            </h4>
            <div className="space-y-2">
              {result.common_biases.map((b, i) => (
                <div key={i} className="text-xs">
                  <div className="font-semibold text-amber-300">{b.bias}</div>
                  <div className="text-amber-100 mt-0.5">{b.mitigation}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <h4 className="text-xs font-semibold text-gray-400 mb-2 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" />
              資料需求
            </h4>
            <ul className="space-y-1">
              {result.data_requirements.map((d, i) => (
                <li key={i} className="text-xs text-gray-300 flex gap-2">
                  <span className="text-gray-600 flex-shrink-0">▸</span>
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* ───── 簡易回測（不需 AI 計畫）───── */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h2 className="text-sm font-semibold text-gray-200 mb-3 flex items-center gap-2">
          <Zap className="w-4 h-4 text-yellow-400" />
          簡易回測（瀏覽器內計算）
        </h2>
        <div className="text-[11px] text-gray-500 mb-3">
          內建兩種典型策略，後端拉真實 K 線後在伺服器計算 equity curve。不需要下載 Python。
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
          <div>
            <label className="block text-xs text-gray-400 mb-1">Ticker</label>
            <input
              value={qbTicker}
              onChange={(e) => setQbTicker(e.target.value)}
              placeholder="2330 / aapl / BTC"
              className="w-full px-3 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-yellow-500 font-mono"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">策略</label>
            <select
              value={qbStrategy}
              onChange={(e) => setQbStrategy(e.target.value as BacktestStrategy)}
              className="w-full px-3 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-yellow-500"
            >
              <option value="sma_cross">SMA 黃金交叉（20/60）</option>
              <option value="rsi_reversion">RSI 均值回歸（買進&lt;30, 賣出&gt;70）</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">回測期間</label>
            <select
              value={qbDays}
              onChange={(e) => setQbDays(Number(e.target.value))}
              className="w-full px-3 py-1.5 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 focus:outline-none focus:border-yellow-500"
            >
              <option value={365}>1 年</option>
              <option value={730}>2 年</option>
              <option value={1095}>3 年</option>
              <option value={1825}>5 年</option>
            </select>
          </div>
        </div>

        <button
          onClick={handleQuickBacktest}
          disabled={qbLoading}
          className="w-full px-4 py-2 bg-yellow-700 hover:bg-yellow-600 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
        >
          {qbLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          執行回測
        </button>

        {qbError && (
          <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
            {qbError}
          </div>
        )}

        {qbResult && (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="bg-gray-800/50 border border-gray-700 rounded p-3">
                <div className="text-[10px] text-gray-500 mb-1">策略總報酬</div>
                <div className={clsx(
                  'text-lg font-bold tabular-nums',
                  qbResult.metrics.total_return_pct > 0 ? 'text-emerald-300' : 'text-rose-300'
                )}>
                  {qbResult.metrics.total_return_pct >= 0 ? '+' : ''}{qbResult.metrics.total_return_pct.toFixed(1)}%
                </div>
              </div>
              <div className="bg-gray-800/50 border border-gray-700 rounded p-3">
                <div className="text-[10px] text-gray-500 mb-1">買入持有對照</div>
                <div className={clsx(
                  'text-lg font-bold tabular-nums',
                  qbResult.metrics.buy_hold_equity > 1 ? 'text-emerald-300' : 'text-rose-300'
                )}>
                  {((qbResult.metrics.buy_hold_equity - 1) * 100).toFixed(1)}%
                </div>
              </div>
              <div className="bg-gray-800/50 border border-gray-700 rounded p-3">
                <div className="text-[10px] text-gray-500 mb-1">Sharpe (年化)</div>
                <div className="text-lg font-bold text-cyan-300 tabular-nums">
                  {qbResult.metrics.sharpe_annualized !== null
                    ? qbResult.metrics.sharpe_annualized.toFixed(2)
                    : '—'}
                </div>
              </div>
              <div className="bg-gray-800/50 border border-gray-700 rounded p-3">
                <div className="text-[10px] text-gray-500 mb-1">最大回撤</div>
                <div className="text-lg font-bold text-rose-300 tabular-nums">
                  {qbResult.metrics.max_drawdown_pct.toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-gray-800/30 border border-gray-700 rounded p-2">
                交易次數：<span className="font-mono text-gray-200">{qbResult.metrics.trade_count}</span>
              </div>
              <div className="bg-gray-800/30 border border-gray-700 rounded p-2">
                勝率：<span className="font-mono text-gray-200">
                  {qbResult.metrics.win_rate !== null
                    ? `${(qbResult.metrics.win_rate * 100).toFixed(1)}%`
                    : '—'}
                </span>
              </div>
            </div>

            {/* Equity curve SVG */}
            <QuickBacktestChart result={qbResult} />

            <div className="text-[11px] text-gray-500">
              {qbResult.date_range.start} ~ {qbResult.date_range.end} · {qbResult.count} 個交易日 · 純 long-only
              · 不含手續費 / 滑價 / 稅
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function QuickBacktestChart({ result }: { result: QuickBacktestResult }) {
  const W = 600;
  const H = 200;
  const PAD_L = 40;
  const PAD_R = 8;
  const PAD_T = 8;
  const PAD_B = 22;

  const points = result.equity_curve;
  if (points.length === 0) return null;
  const equityVals = points.map((p) => p.equity);
  const bhVals = points.map((p) => p.buy_hold);
  const all = [...equityVals, ...bhVals];
  const yMin = Math.min(...all);
  const yMax = Math.max(...all);
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;
  const xStep = points.length > 1 ? innerW / (points.length - 1) : 0;
  const yScale = (v: number) => PAD_T + innerH - ((v - yMin) / (yMax - yMin)) * innerH;
  const eqPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(PAD_L + i * xStep).toFixed(2)},${yScale(p.equity).toFixed(2)}`)
    .join(' ');
  const bhPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(PAD_L + i * xStep).toFixed(2)},${yScale(p.buy_hold).toFixed(2)}`)
    .join(' ');

  // 持倉區間（綠色背景帶）
  const positionBands: { x1: number; x2: number }[] = [];
  let inPos = false;
  let startIdx = 0;
  for (let i = 0; i < points.length; i++) {
    if (!inPos && points[i].position === 1) {
      inPos = true;
      startIdx = i;
    } else if (inPos && points[i].position === 0) {
      inPos = false;
      positionBands.push({ x1: PAD_L + startIdx * xStep, x2: PAD_L + i * xStep });
    }
  }
  if (inPos) positionBands.push({ x1: PAD_L + startIdx * xStep, x2: PAD_L + (points.length - 1) * xStep });

  return (
    <div className="bg-gray-900 border border-gray-800 rounded p-3">
      <div className="text-xs font-semibold text-gray-300 mb-1">資金曲線（持倉期間以綠色背景標示）</div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height: H }}>
        {positionBands.map((b, i) => (
          <rect
            key={i}
            x={b.x1}
            y={PAD_T}
            width={b.x2 - b.x1}
            height={innerH}
            fill="#10b981"
            opacity={0.08}
          />
        ))}
        {[0.25, 0.5, 0.75].map((p) => (
          <line
            key={p}
            x1={PAD_L}
            x2={W - PAD_R}
            y1={PAD_T + innerH * (1 - p)}
            y2={PAD_T + innerH * (1 - p)}
            className="stroke-gray-800"
            strokeWidth={1}
          />
        ))}
        <text x={PAD_L - 4} y={yScale(yMin) + 3} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
          {yMin.toFixed(2)}
        </text>
        <text x={PAD_L - 4} y={yScale(yMax) + 3} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
          {yMax.toFixed(2)}
        </text>
        <text x={PAD_L - 4} y={yScale(1) + 3} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
          1.00
        </text>
        <line x1={PAD_L} x2={W - PAD_R} y1={yScale(1)} y2={yScale(1)} stroke="#6b7280" strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
        <path d={bhPath} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="3 3" />
        <path d={eqPath} fill="none" stroke="#fbbf24" strokeWidth={1.5} />

        <text x={PAD_L} y={H - 6} className="fill-gray-500" style={{ fontSize: 10 }}>
          {points[0].date}
        </text>
        <text x={W - PAD_R} y={H - 6} textAnchor="end" className="fill-gray-500" style={{ fontSize: 10 }}>
          {points[points.length - 1].date}
        </text>
      </svg>
      <div className="flex gap-3 text-[10px] text-gray-500 px-2 pt-1">
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-0.5 bg-yellow-400" /> 策略
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 border-t border-dashed border-gray-500" /> 買入持有
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block w-3 h-2 bg-emerald-500/20 rounded-sm" /> 持倉中
        </span>
      </div>
    </div>
  );
}

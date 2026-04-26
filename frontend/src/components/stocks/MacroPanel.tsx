import { useEffect, useState } from 'react';
import { Activity, Loader2, AlertTriangle, RefreshCw, TrendingUp, TrendingDown } from 'lucide-react';
import clsx from 'clsx';
import { getMacroSnapshot, MacroSnapshot } from '../../api/client';

const RISK_LABEL: Record<MacroSnapshot['overall_risk'], { text: string; color: string }> = {
  low: { text: '低風險環境', color: 'bg-emerald-900/30 text-emerald-300 border-emerald-700' },
  medium: { text: '中度風險', color: 'bg-amber-900/30 text-amber-300 border-amber-700' },
  high: { text: '高風險警示', color: 'bg-rose-900/30 text-rose-300 border-rose-700' },
};

const STATUS_COLOR: Record<string, string> = {
  normal: 'border-gray-700 bg-gray-900',
  caution: 'border-amber-800 bg-amber-900/15',
  extreme: 'border-rose-800 bg-rose-900/20',
};

export function MacroPanel() {
  const [data, setData] = useState<MacroSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { snapshot } = await getMacroSnapshot();
      setData(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : '抓取失敗');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" />
            大盤擇時儀表板
          </h2>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-cyan-300 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
          >
            {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            重新整理
          </button>
        </div>

        {error && (
          <div className="mb-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
            {error}
          </div>
        )}

        {data && (
          <>
            {/* 整體風險 */}
            <div className={clsx('px-4 py-3 mb-3 rounded border text-sm font-semibold flex items-center gap-2 flex-wrap', RISK_LABEL[data.overall_risk].color)}>
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>整體市場風險：{RISK_LABEL[data.overall_risk].text}</span>
              <span className="ml-auto text-[11px] font-normal opacity-70">
                抓取時間 {new Date(data.fetched_at).toLocaleString('zh-TW')}
              </span>
            </div>

            {/* 5 個指標卡 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mb-3">
              {data.indicators.map((ind) => (
                <div key={ind.symbol} className={clsx('rounded border p-3', STATUS_COLOR[ind.status])}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="text-[11px] text-gray-400">{ind.label}</div>
                    <div className="font-mono text-[10px] text-gray-500">{ind.symbol}</div>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <div className="text-2xl font-bold tabular-nums text-gray-100">
                      {ind.value !== null ? ind.value.toFixed(2) : '—'}
                    </div>
                    {ind.change_pct !== null && (
                      <div className={clsx(
                        'flex items-center gap-0.5 text-xs font-mono',
                        ind.change_pct > 0 ? 'text-emerald-300' : ind.change_pct < 0 ? 'text-rose-300' : 'text-gray-400'
                      )}>
                        {ind.change_pct > 0 ? <TrendingUp className="w-3 h-3" /> : ind.change_pct < 0 ? <TrendingDown className="w-3 h-3" /> : null}
                        {ind.change_pct >= 0 ? '+' : ''}{ind.change_pct.toFixed(2)}%
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                    {ind.interpretation}
                  </div>
                </div>
              ))}
            </div>

            {/* 殖利率曲線 */}
            <div className={clsx(
              'rounded border p-3',
              data.yield_curve.inverted ? 'border-rose-800 bg-rose-900/15' : 'border-gray-700 bg-gray-900'
            )}>
              <div className="flex items-center justify-between mb-1.5">
                <h4 className="text-xs font-semibold text-gray-300 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  殖利率曲線（10Y - 3M）
                </h4>
                {data.yield_curve.spread_10y_3m !== null && (
                  <span className={clsx(
                    'text-base font-bold font-mono',
                    data.yield_curve.inverted ? 'text-rose-300' : 'text-emerald-300'
                  )}>
                    {data.yield_curve.spread_10y_3m >= 0 ? '+' : ''}
                    {data.yield_curve.spread_10y_3m.toFixed(2)}%
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                {data.yield_curve.interpretation}
              </p>
            </div>
          </>
        )}
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <h3 className="text-xs font-semibold text-gray-400 mb-2">📚 各指標如何使用</h3>
        <ul className="text-[11px] text-gray-500 space-y-1.5 leading-relaxed">
          <li>
            <strong className="text-gray-300">VIX</strong>：&lt;12 自滿、12-20 正常、20-30 警惕、&gt;30 極度恐慌（歷史抄底點）
          </li>
          <li>
            <strong className="text-gray-300">10Y / 2Y / 3M</strong>：殖利率反映 Fed 政策利率與通膨預期。10Y 是估值基準，影響成長股；3M 貼近政策利率
          </li>
          <li>
            <strong className="text-gray-300">殖利率倒掛（10Y &lt; 3M）</strong>：1989 年以來幾次衰退前夕都倒掛過；不必然立即下跌，但風險意識應提高
          </li>
          <li>
            <strong className="text-gray-300">TAIEX</strong>：台股加權指數；個股動能還是要看大盤臉色
          </li>
        </ul>
      </div>
    </div>
  );
}

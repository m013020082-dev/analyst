import { useEffect, useState } from 'react';
import { Grid3x3, Loader2, RefreshCw } from 'lucide-react';
import clsx from 'clsx';
import { getSectorHeatmap, SectorRow } from '../../api/client';

function colorForReturn(r: number | null): string {
  if (r === null) return 'bg-gray-800 text-gray-500';
  if (r >= 25) return 'bg-emerald-700/60 text-emerald-50 border-emerald-500';
  if (r >= 15) return 'bg-emerald-800/60 text-emerald-100 border-emerald-700';
  if (r >= 5) return 'bg-emerald-900/40 text-emerald-200 border-emerald-800';
  if (r >= 0) return 'bg-gray-700/40 text-gray-200 border-gray-600';
  if (r >= -5) return 'bg-rose-900/40 text-rose-200 border-rose-800';
  if (r >= -15) return 'bg-rose-800/60 text-rose-100 border-rose-700';
  return 'bg-rose-700/60 text-rose-50 border-rose-500';
}

export function SectorHeatmapPanel() {
  const [sectors, setSectors] = useState<SectorRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const { sectors: s } = await getSectorHeatmap();
      setSectors(s);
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
            <Grid3x3 className="w-4 h-4 text-teal-400" />
            產業熱力圖（近 30 日）
          </h2>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-teal-300 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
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

        {loading && sectors.length === 0 && (
          <div className="text-center py-8 text-xs text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
            掃描所有 universe（約 50+ 檔）...
          </div>
        )}

        {sectors.length > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mb-3">
              {sectors.map((s) => (
                <div
                  key={s.sector_key}
                  className={clsx('rounded border p-3', colorForReturn(s.avg_return_30d))}
                >
                  <div className="flex items-baseline justify-between mb-2">
                    <h3 className="text-sm font-semibold">{s.label}</h3>
                    <span className="text-[10px] opacity-70">{s.count} 檔</span>
                  </div>
                  <div className="text-3xl font-bold tabular-nums mb-2">
                    {s.avg_return_30d !== null
                      ? `${s.avg_return_30d >= 0 ? '+' : ''}${s.avg_return_30d.toFixed(1)}%`
                      : '—'}
                  </div>

                  {s.top.length > 0 && (
                    <div className="text-[10px] opacity-80 space-y-0.5">
                      <div className="font-semibold">領漲：</div>
                      {s.top.map((t) => (
                        <div key={t.ticker} className="flex justify-between font-mono">
                          <span>{t.ticker}</span>
                          <span>+{t.return_30d.toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {s.bottom.length > 0 && (
                    <div className="text-[10px] opacity-80 mt-1.5 space-y-0.5">
                      <div className="font-semibold">落後：</div>
                      {s.bottom.map((t) => (
                        <div key={t.ticker} className="flex justify-between font-mono">
                          <span>{t.ticker}</span>
                          <span>{t.return_30d >= 0 ? '+' : ''}{t.return_30d.toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="text-[11px] text-gray-500 leading-relaxed">
              <strong className="text-gray-300">怎麼用：</strong>
              強勢產業裡找個股、弱勢產業先觀望或挑反轉個股。色階：
              <span className="inline-block px-1.5 ml-1 rounded bg-emerald-700/60 text-emerald-50">≥+25%</span>
              <span className="inline-block px-1.5 ml-1 rounded bg-emerald-900/40 text-emerald-200">+5~15%</span>
              <span className="inline-block px-1.5 ml-1 rounded bg-gray-700/40 text-gray-200">±5%</span>
              <span className="inline-block px-1.5 ml-1 rounded bg-rose-800/60 text-rose-100">≤-15%</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

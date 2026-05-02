import { useEffect, useState } from 'react';
import { CheckCircle, AlertTriangle, AlertCircle, Loader2, X } from 'lucide-react';
import clsx from 'clsx';
import { fetchSystemHealth, SystemHealth } from '../../api/client';

export function SystemHealthBadge() {
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    load();
    // 每 5 分鐘重檢
    const t = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetchSystemHealth();
      setHealth(r);
    } catch {
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  const icon = !health ? <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-500" /> :
    health.status === 'healthy' ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> :
    health.status === 'degraded' ? <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> :
    <AlertCircle className="w-3.5 h-3.5 text-rose-400" />;

  const label = !health ? '檢查中' :
    health.status === 'healthy' ? '系統正常' :
    health.status === 'degraded' ? `部分異常 ${health.healthy}/${health.total}` :
    `系統異常 ${health.healthy}/${health.total}`;

  return (
    <>
      <button
        onClick={() => setOpen(!open)}
        title="點擊查看詳細"
        className={clsx(
          'inline-flex items-center gap-1.5 px-2 py-1 rounded text-[11px] border transition-colors',
          health?.status === 'healthy' && 'bg-emerald-900/20 border-emerald-800 text-emerald-300 hover:bg-emerald-900/40',
          health?.status === 'degraded' && 'bg-amber-900/20 border-amber-800 text-amber-300 hover:bg-amber-900/40',
          health?.status === 'unhealthy' && 'bg-rose-900/20 border-rose-800 text-rose-300 hover:bg-rose-900/40',
          !health && 'bg-gray-800 border-gray-700 text-gray-400'
        )}
      >
        {icon}
        {label}
      </button>

      {open && health && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="bg-gray-900 border border-gray-700 rounded-lg max-w-md w-full p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-200">資料源健康狀態</h3>
              <button onClick={() => setOpen(false)} className="text-gray-500 hover:text-gray-300"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-1.5">
              {health.checks.map((c) => (
                <div key={c.name} className="flex items-center gap-2 text-xs">
                  <span className={c.ok ? 'text-emerald-400' : 'text-rose-400'}>{c.ok ? '✓' : '✗'}</span>
                  <span className="text-gray-300 flex-1">{c.name}</span>
                  <span className="text-[10px] text-gray-500 font-mono">{c.ms}ms</span>
                  {c.note && <span className="text-[10px] text-rose-400">{c.note}</span>}
                </div>
              ))}
            </div>
            <button
              onClick={load}
              disabled={loading}
              className="mt-3 w-full px-3 py-1.5 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded text-xs text-gray-300 inline-flex items-center justify-center gap-1"
            >
              {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
              重新檢測
            </button>
          </div>
        </div>
      )}
    </>
  );
}

import { useEffect, useState } from 'react';
import { Calendar, Loader2, RefreshCw, Clock } from 'lucide-react';
import clsx from 'clsx';
import { getUpcomingEvents, UpcomingEvent } from '../../api/client';
import { useWatchlist } from './useWatchlist';

const HORIZON_OPTIONS = [
  { value: 7, label: '7 天' },
  { value: 14, label: '14 天' },
  { value: 30, label: '30 天' },
];

export function EarningsPanel() {
  const { entries: watchlist } = useWatchlist();
  const [horizon, setHorizon] = useState(14);
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extraTickers, setExtraTickers] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const tickers = [
        ...watchlist.map((e) => e.ticker || e.company).filter(Boolean),
        ...extraTickers.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean),
      ];
      if (tickers.length === 0) {
        setEvents([]);
        setError('沒有可查詢的 ticker（先把股票加進自選股，或在下方輸入）');
        return;
      }
      const { events: e } = await getUpcomingEvents(tickers, horizon);
      setEvents(e);
    } catch (err) {
      setError(err instanceof Error ? err.message : '抓取失敗');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [horizon, watchlist.length]);

  const groupedByDate = events.reduce<Record<string, UpcomingEvent[]>>((acc, e) => {
    if (!acc[e.date]) acc[e.date] = [];
    acc[e.date].push(e);
    return acc;
  }, {});

  const dateKeys = Object.keys(groupedByDate).sort();

  return (
    <div className="space-y-4">
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-rose-400" />
            財報日曆
          </h2>
          <div className="flex items-center gap-2">
            <select
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
              className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-gray-300 focus:outline-none focus:border-rose-500"
            >
              {HORIZON_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  未來 {o.label}
                </option>
              ))}
            </select>
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-rose-300 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
            >
              {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
              重新整理
            </button>
          </div>
        </div>

        <div className="text-[11px] text-gray-500 mb-2">
          掃描來源：自選股（{watchlist.length} 檔）+ 下方額外 ticker
        </div>

        <input
          value={extraTickers}
          onChange={(e) => setExtraTickers(e.target.value)}
          placeholder="額外 tickers（用逗號或空白分隔）：AAPL, NVDA, 2330"
          className="w-full px-3 py-1.5 bg-gray-800 border border-gray-700 rounded text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-rose-500 font-mono"
          onKeyDown={(e) => e.key === 'Enter' && load()}
        />

        {error && (
          <div className="mt-3 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">
            {error}
          </div>
        )}
      </div>

      {events.length > 0 && (
        <div className="space-y-2">
          {dateKeys.map((date) => {
            const dayEvents = groupedByDate[date];
            const days = dayEvents[0].days_until;
            const dateLabel = new Date(date).toLocaleDateString('zh-TW', {
              month: 'short',
              day: 'numeric',
              weekday: 'short',
            });
            return (
              <div key={date} className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
                <div className="px-4 py-2 bg-gray-800/50 border-b border-gray-800 flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-rose-400" />
                  <span className="text-sm font-semibold text-gray-200">{dateLabel}</span>
                  <span className={clsx(
                    'text-[11px] px-1.5 py-0.5 rounded font-mono',
                    days <= 3 ? 'bg-rose-900/40 text-rose-200' :
                    days <= 7 ? 'bg-amber-900/40 text-amber-200' :
                    'bg-gray-800 text-gray-400'
                  )}>
                    {days === 0 ? '今天' : days === 1 ? '明天' : `${days} 天後`}
                  </span>
                  <span className="ml-auto text-[11px] text-gray-500">
                    {dayEvents.length} 個事件
                  </span>
                </div>
                <div className="divide-y divide-gray-800">
                  {dayEvents.map((e, i) => (
                    <div key={i} className="px-4 py-2 flex items-center gap-3 flex-wrap">
                      <span className={clsx(
                        'text-[10px] px-1.5 py-0.5 rounded border font-mono',
                        e.market === 'tw'
                          ? 'bg-emerald-900/30 text-emerald-300 border-emerald-900'
                          : 'bg-blue-900/30 text-blue-300 border-blue-900'
                      )}>
                        {e.market === 'tw' ? 'TW' : 'US'}
                      </span>
                      <span className="font-mono text-sm font-bold text-gray-200">{e.ticker}</span>
                      <span className="text-xs text-gray-400">
                        {e.type === 'earnings' ? '財報公告' : '月營收公布'}
                      </span>
                      {e.details.eps_estimated !== undefined && e.details.eps_estimated !== null && (
                        <span className="text-xs text-cyan-300 font-mono">
                          EPS 預估 {e.details.eps_estimated.toFixed(2)}
                        </span>
                      )}
                      {e.details.revenue_estimated !== undefined && e.details.revenue_estimated !== null && (
                        <span className="text-xs text-gray-400 font-mono">
                          營收 ${(e.details.revenue_estimated / 1e9).toFixed(2)}B
                        </span>
                      )}
                      {e.details.note && (
                        <span className="text-[10px] text-gray-500 italic">{e.details.note}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && events.length === 0 && !error && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-center text-xs text-gray-500">
          未來 {horizon} 天內無排定的財報事件
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { TrendingUp, Brain, Star, LineChart, ChevronDown, ChevronUp, Activity } from 'lucide-react';
import clsx from 'clsx';
import { StockSubtab } from './stocksUrlState';

const OPEN_KEY = 'stock_dashboard_open';

const COUNT_KEYS = [
  'stock_history_industry',
  'stock_history_opinion',
  'stock_history_screener',
  'stock_history_backtest',
  'stock_watchlist',
] as const;

interface Counts {
  industry: number;
  opinion: number;
  screener: number;
  backtest: number;
  watchlist: number;
}

function readCount(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function readAllCounts(): Counts {
  return {
    industry: readCount('stock_history_industry'),
    opinion: readCount('stock_history_opinion'),
    screener: readCount('stock_history_screener'),
    backtest: readCount('stock_history_backtest'),
    watchlist: readCount('stock_watchlist'),
  };
}

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

function writeOpen(v: boolean) {
  try {
    localStorage.setItem(OPEN_KEY, v ? '1' : '0');
  } catch {
    /* ignore */
  }
}

interface Props {
  onJump: (tab: StockSubtab) => void;
}

export function StocksDashboard({ onJump }: Props) {
  const [counts, setCounts] = useState<Counts>(() => readAllCounts());
  const [open, setOpen] = useState<boolean>(() => readOpen());

  // Refresh counts when localStorage changes (cross-tab) and on focus
  useEffect(() => {
    const refresh = () => setCounts(readAllCounts());
    const onStorage = (e: StorageEvent) => {
      if (e.key && (COUNT_KEYS as readonly string[]).includes(e.key)) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refresh);
    const interval = window.setInterval(refresh, 4000);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refresh);
      window.clearInterval(interval);
    };
  }, []);

  const total = counts.industry + counts.opinion + counts.screener + counts.backtest + counts.watchlist;
  if (total === 0) return null;

  const cards = [
    { id: 'industry' as const, label: '產業分析', count: counts.industry, icon: TrendingUp, color: 'text-indigo-400 border-indigo-900/60 hover:border-indigo-700 hover:bg-indigo-900/20' },
    { id: 'screener' as const, label: '研究候選', count: counts.screener, icon: Activity, color: 'text-emerald-400 border-emerald-900/60 hover:border-emerald-700 hover:bg-emerald-900/20' },
    { id: 'opinion' as const, label: '個股觀點', count: counts.opinion, icon: Brain, color: 'text-purple-400 border-purple-900/60 hover:border-purple-700 hover:bg-purple-900/20' },
    { id: 'backtest' as const, label: '回測計畫', count: counts.backtest, icon: LineChart, color: 'text-blue-400 border-blue-900/60 hover:border-blue-700 hover:bg-blue-900/20' },
    { id: 'watchlist' as const, label: '自選股', count: counts.watchlist, icon: Star, color: 'text-yellow-400 border-yellow-900/60 hover:border-yellow-700 hover:bg-yellow-900/20' },
  ];

  return (
    <div className="mt-3 bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
      <button
        onClick={() => {
          const next = !open;
          setOpen(next);
          writeOpen(next);
        }}
        className="w-full flex items-center gap-2 px-4 py-2 text-gray-300 hover:bg-gray-800/50 transition-colors"
      >
        <Activity className="w-3.5 h-3.5 text-gray-400" />
        <span className="text-xs font-semibold flex-1 text-left">研究儀表板</span>
        <span className="text-[11px] text-gray-500">本機已累積 {total} 筆紀錄</span>
        {open ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
      </button>

      {open && (
        <div className="px-3 pb-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 border-t border-gray-800 pt-3">
          {cards.map((c) => {
            const Icon = c.icon;
            const disabled = c.count === 0;
            return (
              <button
                key={c.id}
                onClick={() => !disabled && onJump(c.id)}
                disabled={disabled}
                className={clsx(
                  'bg-gray-900 border rounded-lg p-3 transition-colors text-left',
                  disabled ? 'opacity-40 cursor-not-allowed border-gray-800' : c.color
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Icon className="w-3.5 h-3.5" />
                  <span className="text-[11px] text-gray-400">{c.label}</span>
                </div>
                <div className="text-2xl font-bold tabular-nums">{c.count}</div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { TrendingUp, Brain, Star, LineChart, ChevronDown, ChevronUp, Activity, Clock, ArrowRight } from 'lucide-react';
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

interface MostRecent {
  tab: StockSubtab;
  timestamp: number;
  label: string;
  type: string;
  accentClass: string;
}

function readMostRecent(): MostRecent | null {
  const sources: { tab: StockSubtab; key: string; type: string; accentClass: string; tsField: 'timestamp' | 'addedAt'; labelField: 'label' | string }[] = [
    { tab: 'industry', key: 'stock_history_industry', type: '產業趨勢', accentClass: 'text-indigo-300', tsField: 'timestamp', labelField: 'label' },
    { tab: 'screener', key: 'stock_history_screener', type: '研究候選', accentClass: 'text-emerald-300', tsField: 'timestamp', labelField: 'label' },
    { tab: 'opinion', key: 'stock_history_opinion', type: '個股觀點', accentClass: 'text-purple-300', tsField: 'timestamp', labelField: 'label' },
    { tab: 'backtest', key: 'stock_history_backtest', type: '回測計畫', accentClass: 'text-blue-300', tsField: 'timestamp', labelField: 'label' },
    { tab: 'watchlist', key: 'stock_watchlist', type: '自選股', accentClass: 'text-yellow-300', tsField: 'addedAt', labelField: 'company' },
  ];

  let best: MostRecent | null = null;
  for (const s of sources) {
    try {
      const raw = localStorage.getItem(s.key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) continue;
      const head = parsed[0];
      const ts = typeof head[s.tsField] === 'number' ? head[s.tsField] : 0;
      const lbl = typeof head[s.labelField] === 'string' ? head[s.labelField] : '';
      if (!ts || !lbl) continue;
      if (!best || ts > best.timestamp) {
        best = { tab: s.tab, timestamp: ts, label: lbl, type: s.type, accentClass: s.accentClass };
      }
    } catch {
      /* skip */
    }
  }
  return best;
}

function relativeTime(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return '剛剛';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分鐘前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小時前`;
  return `${Math.floor(diff / 86400)} 天前`;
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
  const [recent, setRecent] = useState<MostRecent | null>(() => readMostRecent());
  const [open, setOpen] = useState<boolean>(() => readOpen());

  // Refresh counts when localStorage changes (cross-tab) and on focus
  useEffect(() => {
    const refresh = () => {
      setCounts(readAllCounts());
      setRecent(readMostRecent());
    };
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
        <>
          <div className="px-3 pt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 border-t border-gray-800">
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
          {recent && (
            <button
              onClick={() => onJump(recent.tab)}
              className="w-full px-3 py-2 mt-2 mx-3 mb-3 flex items-center gap-2 text-xs text-gray-400 hover:text-gray-200 bg-gray-800/40 hover:bg-gray-800 rounded transition-colors"
              style={{ width: 'calc(100% - 1.5rem)' }}
            >
              <Clock className="w-3 h-3 flex-shrink-0" />
              <span className="text-gray-500">最近：</span>
              <span className={clsx('font-medium truncate', recent.accentClass)}>
                {recent.type} · {recent.label}
              </span>
              <span className="text-gray-500 flex-shrink-0">· {relativeTime(recent.timestamp)}</span>
              <ArrowRight className="w-3 h-3 ml-auto flex-shrink-0 opacity-60" />
            </button>
          )}
          {!recent && <div className="pb-3" />}
        </>
      )}
    </div>
  );
}

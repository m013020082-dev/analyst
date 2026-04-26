import { useEffect, useState } from 'react';
import {
  Search, TrendingUp, Brain, BarChart3, Radar, Calendar, Activity, Loader2,
  ArrowRight, Star, Flame, Grid3x3, GitCompareArrows,
} from 'lucide-react';
import clsx from 'clsx';
import {
  getMacroSnapshot, getUpcomingEvents, getSectorHeatmap,
  MacroSnapshot, UpcomingEvent, SectorRow,
} from '../../api/client';
import { useWatchlist } from './useWatchlist';
import { StockSubtab } from './stocksUrlState';

interface Props {
  onJumpTab: (tab: StockSubtab) => void;
  onAnalyzeTicker: (input: { ticker?: string; company: string }) => void;
}

interface ActionCard {
  id: StockSubtab;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const ACTIONS: ActionCard[] = [
  { id: 'discover', title: '潛力股雷達', desc: '掃 universe 找營收 + 動能強的股', icon: Radar, color: 'border-pink-700 bg-pink-900/10 text-pink-300' },
  { id: 'opinion',  title: '個股觀點',   desc: '輸入公司，AI 給觀點 + 真實財報', icon: Brain, color: 'border-purple-700 bg-purple-900/10 text-purple-300' },
  { id: 'momentum', title: '動能排行',   desc: '比較多檔近期報酬，找最強的', icon: Flame, color: 'border-orange-700 bg-orange-900/10 text-orange-300' },
  { id: 'heatmap',  title: '產業熱力圖', desc: '看哪個產業最強、最弱', icon: Grid3x3, color: 'border-teal-700 bg-teal-900/10 text-teal-300' },
  { id: 'industry', title: '產業趨勢',   desc: 'AI 整理產業驅動因子與風險', icon: TrendingUp, color: 'border-indigo-700 bg-indigo-900/10 text-indigo-300' },
  { id: 'pair',     title: '配對交易',   desc: '兩檔相關股算 spread Z-score', icon: GitCompareArrows, color: 'border-violet-700 bg-violet-900/10 text-violet-300' },
];

export function HomePanel({ onJumpTab, onAnalyzeTicker }: Props) {
  const [macro, setMacro] = useState<MacroSnapshot | null>(null);
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [sectors, setSectors] = useState<SectorRow[]>([]);
  const [searchTicker, setSearchTicker] = useState('');
  const [macroLoading, setMacroLoading] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const { entries: watchlist } = useWatchlist();

  useEffect(() => {
    setMacroLoading(true);
    getMacroSnapshot()
      .then(({ snapshot }) => setMacro(snapshot))
      .catch(() => {})
      .finally(() => setMacroLoading(false));

    setSuggestionsLoading(true);
    getSectorHeatmap()
      .then(({ sectors }) => setSectors(sectors))
      .catch(() => {})
      .finally(() => setSuggestionsLoading(false));
  }, []);

  useEffect(() => {
    if (watchlist.length === 0) return;
    const tickers = watchlist.map((e) => e.ticker || e.company).filter(Boolean);
    getUpcomingEvents(tickers, 7)
      .then(({ events }) => setEvents(events.slice(0, 5)))
      .catch(() => {});
  }, [watchlist.length]);

  const macroBadgeColor =
    macro?.overall_risk === 'high' ? 'bg-rose-900/40 text-rose-200 border-rose-800'
    : macro?.overall_risk === 'medium' ? 'bg-amber-900/40 text-amber-200 border-amber-800'
    : 'bg-emerald-900/40 text-emerald-200 border-emerald-800';

  const vix = macro?.indicators.find((i) => i.symbol === '^VIX');
  const taiex = macro?.indicators.find((i) => i.symbol === 'TAIEX');

  const handleSearch = () => {
    const t = searchTicker.trim();
    if (t) {
      onAnalyzeTicker({ company: t });
      setSearchTicker('');
    }
  };

  // 從熱力圖各產業 top 股聚合，按 30 日報酬排序，dedup 後取 top 8
  const suggestions = (() => {
    const seen = new Set<string>();
    const all = sectors
      .flatMap((s) =>
        s.top.map((t) => ({
          ticker: t.ticker,
          name: t.name,
          return_30d: t.return_30d,
          sector: s.label,
        }))
      )
      .sort((a, b) => b.return_30d - a.return_30d);
    const out: typeof all = [];
    for (const s of all) {
      if (seen.has(s.ticker)) continue;
      seen.add(s.ticker);
      out.push(s);
      if (out.length >= 8) break;
    }
    return out;
  })();

  return (
    <div className="space-y-4">
      {/* 搜尋列：輸入 ticker → 個股觀點 */}
      <div className="bg-gradient-to-br from-gray-900 via-gray-900 to-purple-950/30 border border-purple-900/40 rounded-lg p-4">
        <div className="flex items-center gap-2 mb-2 text-xs text-gray-400">
          <Search className="w-3.5 h-3.5" />
          <span>輸入股票代碼立即分析</span>
        </div>
        <div className="flex gap-2">
          <input
            value={searchTicker}
            onChange={(e) => setSearchTicker(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="2330 / AAPL / NVDA / 台積電"
            className="flex-1 px-4 py-2.5 bg-gray-800 border border-gray-700 rounded text-base text-gray-100 placeholder-gray-600 focus:outline-none focus:border-purple-500 font-mono"
          />
          <button
            onClick={handleSearch}
            disabled={!searchTicker.trim()}
            className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Brain className="w-4 h-4" />
            分析
          </button>
        </div>
        <div className="text-[11px] text-gray-500 mt-1.5">
          自動偵測：4-6 數字 → 台股 (FinMind 真實財報)；字母 → 美股 (FMP)；BTC/ETH → 加密幣
        </div>

        {/* 今日推薦 chips */}
        <div className="mt-3 pt-3 border-t border-gray-800">
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[11px] text-gray-400 flex items-center gap-1.5">
              <Flame className="w-3 h-3 text-orange-400" />
              今日推薦
              <span className="text-[10px] text-gray-400 font-normal ml-1">過去 30 日漲幅排名（非未來預測）</span>
              {suggestionsLoading && <Loader2 className="w-3 h-3 animate-spin text-gray-500" />}
            </div>
            <button
              onClick={() => onJumpTab('heatmap')}
              className="text-[11px] text-orange-400 hover:text-orange-300 underline underline-offset-2"
            >
              完整熱力圖 →
            </button>
          </div>
          {suggestions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((s) => (
                <button
                  key={s.ticker}
                  onClick={() => onAnalyzeTicker({ ticker: s.ticker, company: s.name && s.name !== s.ticker ? s.name : s.ticker })}
                  className={clsx(
                    'flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs transition-colors',
                    s.return_30d >= 30
                      ? 'bg-emerald-900/30 text-emerald-200 border-emerald-700 hover:bg-emerald-900/50'
                      : s.return_30d >= 15
                        ? 'bg-emerald-900/20 text-emerald-300 border-emerald-800 hover:bg-emerald-900/40'
                        : 'bg-gray-800 text-gray-300 border-gray-700 hover:bg-gray-700'
                  )}
                  title={`${s.sector} · 過去 30 日 +${s.return_30d.toFixed(1)}%（非預測，是歷史漲幅）`}
                >
                  <span className="font-mono font-semibold">{s.ticker}</span>
                  {s.name && s.name !== s.ticker && (
                    <span className="text-[11px] opacity-90">{s.name}</span>
                  )}
                  <span className="text-[10px] opacity-70 font-mono">30D +{s.return_30d.toFixed(1)}%</span>
                </button>
              ))}
            </div>
          ) : !suggestionsLoading ? (
            <div className="text-[11px] text-gray-500">
              載入推薦中... 或可直接輸入代碼分析
            </div>
          ) : null}
        </div>
      </div>

      {/* 大盤狀態 一行 */}
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-xs font-semibold text-gray-300">市場狀態</span>
          </div>
          {macroLoading && <Loader2 className="w-3 h-3 animate-spin text-gray-500" />}
          {macro && (
            <>
              <span className={clsx('px-2 py-0.5 text-[11px] rounded border font-semibold', macroBadgeColor)}>
                風險：{macro.overall_risk === 'high' ? '高' : macro.overall_risk === 'medium' ? '中' : '低'}
              </span>
              {vix && vix.value !== null && (
                <span className="text-xs text-gray-300">
                  VIX <span className="font-mono text-gray-100">{vix.value.toFixed(2)}</span>
                  {vix.change_pct !== null && (
                    <span className={clsx(
                      'ml-1 font-mono',
                      vix.change_pct > 0 ? 'text-rose-300' : 'text-emerald-300'
                    )}>
                      {vix.change_pct >= 0 ? '+' : ''}{vix.change_pct.toFixed(1)}%
                    </span>
                  )}
                </span>
              )}
              {taiex && taiex.value !== null && (
                <span className="text-xs text-gray-300">
                  TAIEX <span className="font-mono text-gray-100">{taiex.value.toFixed(0)}</span>
                  {taiex.change_pct !== null && (
                    <span className={clsx(
                      'ml-1 font-mono',
                      taiex.change_pct > 0 ? 'text-emerald-300' : 'text-rose-300'
                    )}>
                      {taiex.change_pct >= 0 ? '+' : ''}{taiex.change_pct.toFixed(2)}%
                    </span>
                  )}
                </span>
              )}
              {macro.yield_curve.spread_10y_3m !== null && (
                <span className="text-xs text-gray-300">
                  殖利率曲線 <span className={clsx(
                    'font-mono',
                    macro.yield_curve.inverted ? 'text-rose-300' : 'text-gray-100'
                  )}>
                    {macro.yield_curve.spread_10y_3m >= 0 ? '+' : ''}{macro.yield_curve.spread_10y_3m.toFixed(2)}%
                  </span>
                  {macro.yield_curve.inverted && (
                    <span className="ml-1 text-rose-400">(倒掛)</span>
                  )}
                </span>
              )}
              <button
                onClick={() => onJumpTab('macro')}
                className="ml-auto text-[11px] text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
              >
                完整大盤儀表板 →
              </button>
            </>
          )}
        </div>
      </div>

      {/* 兩欄：自選股 + 近期事件 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* 自選股 */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-yellow-300 flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5" />
              自選股 ({watchlist.length})
            </h3>
            <button
              onClick={() => onJumpTab('watchlist')}
              className="text-[11px] text-yellow-400 hover:text-yellow-300 flex items-center gap-1"
            >
              管理 <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {watchlist.length === 0 ? (
            <div className="text-xs text-gray-500 py-4 text-center">
              還沒加任何股票。
              <button
                onClick={() => onJumpTab('watchlist')}
                className="ml-2 text-yellow-400 hover:text-yellow-300 underline"
              >
                去加幾檔熱門代碼
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              {watchlist.slice(0, 5).map((e) => (
                <button
                  key={e.id}
                  onClick={() => onAnalyzeTicker({ ticker: e.ticker, company: e.company })}
                  className="w-full flex items-center gap-2 px-2 py-1.5 hover:bg-gray-800/60 rounded transition-colors text-left"
                >
                  {e.ticker && <span className="font-mono text-xs text-yellow-300">{e.ticker}</span>}
                  <span className="text-xs text-gray-300 truncate">{e.company}</span>
                  <ArrowRight className="w-3 h-3 ml-auto text-gray-600" />
                </button>
              ))}
              {watchlist.length > 5 && (
                <div className="text-[11px] text-gray-500 text-center pt-1">
                  ... 還有 {watchlist.length - 5} 檔
                </div>
              )}
            </div>
          )}
        </div>

        {/* 近期財報 */}
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-rose-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              本週財報事件
            </h3>
            <button
              onClick={() => onJumpTab('earnings')}
              className="text-[11px] text-rose-400 hover:text-rose-300 flex items-center gap-1"
            >
              完整日曆 <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {events.length === 0 ? (
            <div className="text-xs text-gray-500 py-4 text-center">
              {watchlist.length === 0 ? '先加自選股，這裡會顯示其財報日' : '近 7 天內無排定事件'}
            </div>
          ) : (
            <div className="space-y-1">
              {events.map((e, i) => (
                <div key={i} className="flex items-center gap-2 px-2 py-1.5 hover:bg-gray-800/60 rounded">
                  <span className={clsx(
                    'text-[10px] px-1.5 py-0.5 rounded font-mono font-bold',
                    e.days_until <= 1 ? 'bg-rose-900/40 text-rose-200' :
                    e.days_until <= 3 ? 'bg-amber-900/40 text-amber-200' :
                    'bg-gray-800 text-gray-400'
                  )}>
                    {e.days_until === 0 ? '今天' : e.days_until === 1 ? '明天' : `+${e.days_until}d`}
                  </span>
                  <span className="font-mono text-xs text-gray-200">{e.ticker}</span>
                  <span className="text-[11px] text-gray-500">
                    {e.type === 'earnings' ? '財報' : '月營收'}
                  </span>
                  {e.details.eps_estimated !== undefined && e.details.eps_estimated !== null && (
                    <span className="ml-auto text-[11px] text-cyan-300 font-mono">
                      EPS {e.details.eps_estimated.toFixed(2)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 6 個功能卡片 */}
      <div>
        <h3 className="text-xs font-semibold text-gray-400 mb-2 px-1">功能入口</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {ACTIONS.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.id}
                onClick={() => onJumpTab(a.id)}
                className={clsx(
                  'rounded-lg border p-3 transition-colors text-left hover:bg-gray-800/40',
                  a.color
                )}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Icon className="w-4 h-4" />
                  <span className="text-sm font-semibold">{a.title}</span>
                </div>
                <div className="text-[11px] opacity-80">{a.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-3 text-[11px] text-gray-500 leading-relaxed">
        <div className="flex items-center gap-1.5 mb-1">
          <BarChart3 className="w-3 h-3 text-gray-400" />
          <strong className="text-gray-300">其他工具</strong>
        </div>
        策略回測 / 配對交易 / 技術指標 等深入工具在上方分頁。可按 <kbd className="px-1 py-0.5 bg-gray-800 border border-gray-700 rounded text-[10px] font-mono">?</kbd> 看快捷鍵。
      </div>
    </div>
  );
}

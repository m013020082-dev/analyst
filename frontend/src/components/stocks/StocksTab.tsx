import { useCallback, useEffect, useState } from 'react';
import { TrendingUp, Filter, Brain, LineChart, BarChart3, Sparkles, Star, RotateCcw, Keyboard, Flame, GitCompareArrows, Radar, Activity, Calendar, Grid3x3, Home, Target, Youtube, MessageSquare, AtSign } from 'lucide-react';
import clsx from 'clsx';
import { parseStocksHash, writeStocksHash, StockSubtab } from './stocksUrlState';
import { useStocksKeyboard } from './useStocksKeyboard';
import { ShortcutsOverlay } from './ShortcutsOverlay';
import { StockDisclaimerBanner } from './StockDisclaimerBanner';
import { IndustryAnalysisPanel } from './IndustryAnalysisPanel';
import { StockScreenerPanel } from './StockScreenerPanel';
import { StockOpinionPanel } from './StockOpinionPanel';
import { BacktestPlanPanel } from './BacktestPlanPanel';
import { TechnicalIndicatorsPanel } from './TechnicalIndicatorsPanel';
import { WatchlistPanel } from './WatchlistPanel';
import { MomentumPanel } from './MomentumPanel';
import { PairTradingPanel } from './PairTradingPanel';
import { DiscoverPanel } from './DiscoverPanel';
import { MacroPanel } from './MacroPanel';
import { EarningsPanel } from './EarningsPanel';
import { SectorHeatmapPanel } from './SectorHeatmapPanel';
import { HomePanel } from './HomePanel';
import { TargetGapPanel } from './TargetGapPanel';
import { AnalystInsightsPanel } from './AnalystInsightsPanel';
import { PttSentimentPanel } from './PttSentimentPanel';
import { ThreadsSentimentPanel } from './ThreadsSentimentPanel';
import { SystemHealthBadge } from './SystemHealthBadge';
import { StocksOnboarding, isOnboarded } from './StocksOnboarding';
import { StocksDashboard } from './StocksDashboard';

type SubTab = StockSubtab;

const STOCK_LOCAL_KEYS = [
  'stock_history_industry',
  'stock_history_screener',
  'stock_history_opinion',
  'stock_history_backtest',
  'stock_watchlist',
  'stock_disclaimer_collapsed',
] as const;

function summarizeLocalData(): { keysWithData: number; totalEntries: number } {
  let keysWithData = 0;
  let totalEntries = 0;
  for (const key of STOCK_LOCAL_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      keysWithData++;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) totalEntries += parsed.length;
      } catch {
        /* not JSON */
      }
    } catch {
      /* localStorage unavailable */
    }
  }
  return { keysWithData, totalEntries };
}

function resetAllStockData() {
  for (const key of STOCK_LOCAL_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }
}

interface TabDef { id: SubTab; label: string; icon: React.ComponentType<{ className?: string }>; color: string; group?: string }

const HOME_TAB: TabDef = { id: 'home', label: '首頁', icon: Home, color: 'bg-gray-700' };

const BASIC_TABS: TabDef[] = [
  // 發現
  { id: 'discover', label: '潛力股雷達', icon: Radar, color: 'bg-pink-700', group: '發現' },
  { id: 'targetgap', label: '綜合評估', icon: Target, color: 'bg-cyan-700', group: '發現' },
  { id: 'analyst', label: '分析師風向', icon: Youtube, color: 'bg-red-700', group: '發現' },
  { id: 'ptt', label: 'PTT 輿情', icon: MessageSquare, color: 'bg-orange-700', group: '發現' },
  { id: 'threads', label: 'Threads 輿情', icon: AtSign, color: 'bg-purple-700', group: '發現' },
  { id: 'heatmap', label: '產業熱力圖', icon: Grid3x3, color: 'bg-teal-700', group: '發現' },
  { id: 'industry', label: '產業趨勢', icon: TrendingUp, color: 'bg-indigo-700', group: '發現' },
  { id: 'screener', label: '研究候選名單', icon: Filter, color: 'bg-emerald-700', group: '發現' },
  // 監控
  { id: 'watchlist', label: '自選股', icon: Star, color: 'bg-yellow-700', group: '監控' },
  { id: 'earnings', label: '財報日曆', icon: Calendar, color: 'bg-rose-700', group: '監控' },
  { id: 'macro', label: '大盤擇時', icon: Activity, color: 'bg-cyan-700', group: '監控' },
];

const ADVANCED_TABS: TabDef[] = [
  // 研究 / 策略
  { id: 'opinion', label: '個股觀點', icon: Brain, color: 'bg-purple-700', group: '研究' },
  { id: 'pair', label: '配對交易', icon: GitCompareArrows, color: 'bg-violet-700', group: '研究' },
  { id: 'backtest', label: '策略回測框架', icon: LineChart, color: 'bg-blue-700', group: '研究' },
  { id: 'indicators', label: '技術指標', icon: BarChart3, color: 'bg-cyan-700', group: '研究' },
];

export function StocksTab() {
  const [subTab, setSubTab] = useState<SubTab>('home');
  const [advancedMode, setAdvancedMode] = useState(false);
  const [pendingOpinionCompany, setPendingOpinionCompany] = useState<string | null>(null);
  const [pendingOpinionTicker, setPendingOpinionTicker] = useState<string | null>(null);
  const [pendingOpinionRegion, setPendingOpinionRegion] = useState<string | null>(null);
  const [pendingIndicatorTicker, setPendingIndicatorTicker] = useState<string | null>(null);
  const [pendingScreenerQuery, setPendingScreenerQuery] = useState<{
    industry?: string;
    region?: string;
    market_cap?: 'small' | 'mid' | 'large' | 'any';
    growth_profile?: 'high_growth' | 'stable' | 'turnaround' | 'any';
    notes?: string;
  } | null>(null);
  const [pendingIndustryQuery, setPendingIndustryQuery] = useState<{ industry: string; region?: string; horizon?: number } | null>(null);
  const [pendingBacktestQuery, setPendingBacktestQuery] = useState<{ strategy: string; market?: string; period?: string } | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => !isOnboarded());
  const [showShortcuts, setShowShortcuts] = useState(false);

  const switchTab = useCallback(
    (tab: SubTab) => {
      if (tab === 'opinion' || tab === 'backtest' || tab === 'indicators' || tab === 'pair') {
        setAdvancedMode((prev) => prev || true);
      }
      setSubTab(tab);
    },
    []
  );

  useStocksKeyboard({
    onSwitchTab: switchTab,
    onToggleHelp: () => setShowShortcuts((v) => !v),
    onCloseHelp: () => setShowShortcuts(false),
  });

  // Read hash on mount: route to subtab + populate pending state
  useEffect(() => {
    const { subtab, params } = parseStocksHash();
    if (!subtab) return;
    if (subtab === 'opinion' || subtab === 'backtest' || subtab === 'indicators' || subtab === 'pair') {
      setAdvancedMode(true);
    }
    setSubTab(subtab);
    if (subtab === 'industry' && params.industry) {
      setPendingIndustryQuery({
        industry: params.industry,
        region: params.region,
        horizon: params.horizon ? Number(params.horizon) : undefined,
      });
    } else if (subtab === 'screener' && (params.industry || params.region || params.market_cap || params.growth_profile || params.notes)) {
      const mc = params.market_cap;
      const gp = params.growth_profile;
      setPendingScreenerQuery({
        industry: params.industry,
        region: params.region,
        market_cap: mc === 'small' || mc === 'mid' || mc === 'large' || mc === 'any' ? mc : undefined,
        growth_profile:
          gp === 'high_growth' || gp === 'stable' || gp === 'turnaround' || gp === 'any' ? gp : undefined,
        notes: params.notes,
      });
    } else if (subtab === 'opinion' && params.company) {
      setPendingOpinionCompany(params.company);
      setPendingOpinionTicker(params.ticker || null);
      setPendingOpinionRegion(params.region || null);
    } else if (subtab === 'indicators' && params.ticker) {
      setPendingIndicatorTicker(params.ticker);
    } else if (subtab === 'backtest' && params.strategy) {
      setPendingBacktestQuery({
        strategy: params.strategy,
        market: params.market,
        period: params.period,
      });
    }
  }, []);

  // Write hash when sub-tab changes (preserves scrollY via replaceState)
  useEffect(() => {
    writeStocksHash(subTab, {});
  }, [subTab]);

  const activeTabs = advancedMode ? [HOME_TAB, ...BASIC_TABS, ...ADVANCED_TABS] : [HOME_TAB, ...BASIC_TABS];
  const activeTabConfig = activeTabs.find((t) => t.id === subTab) || HOME_TAB;

  const handleDrillDownToOpinion = (company: string) => {
    setPendingOpinionCompany(company);
    if (!advancedMode) setAdvancedMode(true);
    setSubTab('opinion');
  };

  const handleSendToIndicators = (ticker: string) => {
    if (!ticker.trim()) return;
    setPendingIndicatorTicker(ticker);
    if (!advancedMode) setAdvancedMode(true);
    setSubTab('indicators');
  };

  const handleDrillDownToScreener = (industry: string) => {
    if (!industry.trim()) return;
    setPendingScreenerQuery({ industry });
    setSubTab('screener');
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex-shrink-0 px-4 pt-4">
        <StockDisclaimerBanner />

        <StocksDashboard onJump={switchTab} />

        {showOnboarding && (
          <StocksOnboarding
            onTryIndustry={() => {
              setShowOnboarding(false);
              setSubTab('industry');
              setPendingIndustryQuery({ industry: 'AI 基礎設施', region: '台股 / 美股', horizon: 3 });
            }}
            onTryOpinion={() => {
              setShowOnboarding(false);
              setAdvancedMode(true);
              setSubTab('opinion');
              setPendingOpinionCompany('台積電');
              setPendingOpinionTicker('tsm.us');
              setPendingOpinionRegion('美股');
            }}
            onTryIndicators={() => {
              setShowOnboarding(false);
              setAdvancedMode(true);
              setSubTab('indicators');
              setPendingIndicatorTicker('aapl.us');
            }}
            onSkip={() => setShowOnboarding(false)}
          />
        )}

        <div className="mt-4 flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-1 p-1 bg-gray-800 rounded-lg overflow-x-auto max-w-full">
            {/* Home pinned first */}
            <button
              onClick={() => setSubTab('home')}
              className={clsx(
                'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap flex-shrink-0',
                subTab === 'home' ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-gray-200'
              )}
            >
              <Home className="w-3.5 h-3.5" />
              首頁
            </button>
            {/* Group separator */}
            <div className="h-5 w-px bg-gray-700 mx-1 flex-shrink-0" />
            {/* 發現 group */}
            {activeTabs.filter((t) => t.group === '發現').map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setSubTab(t.id)}
                  className={clsx(
                    'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap flex-shrink-0',
                    subTab === t.id ? `${t.color} text-white` : 'text-gray-400 hover:text-gray-200'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
            <div className="h-5 w-px bg-gray-700 mx-1 flex-shrink-0" />
            {/* 監控 group */}
            {activeTabs.filter((t) => t.group === '監控').map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setSubTab(t.id)}
                  className={clsx(
                    'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap flex-shrink-0',
                    subTab === t.id ? `${t.color} text-white` : 'text-gray-400 hover:text-gray-200'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
            {/* 研究 group (advanced) */}
            {advancedMode && (
              <>
                <div className="h-5 w-px bg-gray-700 mx-1 flex-shrink-0" />
                {activeTabs.filter((t) => t.group === '研究').map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setSubTab(t.id)}
                      className={clsx(
                        'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap flex-shrink-0',
                        subTab === t.id ? `${t.color} text-white` : 'text-gray-400 hover:text-gray-200'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto flex-shrink-0 flex-wrap">
            <SystemHealthBadge />
            <button
              onClick={() => setShowShortcuts(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border bg-gray-800 text-gray-400 border-gray-700 hover:text-indigo-300 hover:border-indigo-800 hover:bg-indigo-900/20 transition-colors whitespace-nowrap"
              title="鍵盤快捷鍵（按 ?）"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden md:inline">快捷鍵</span>
            </button>
            <button
              onClick={() => {
                const { keysWithData, totalEntries } = summarizeLocalData();
                if (keysWithData === 0) {
                  alert('目前沒有任何本機資料可清除。');
                  return;
                }
                const detail =
                  `將清除以下本機資料（共 ${keysWithData} 項，${totalEntries} 筆紀錄）：\n` +
                  `· 產業趨勢分析歷史\n` +
                  `· 研究候選名單歷史\n` +
                  `· 個股觀點歷史\n` +
                  `· 回測計畫歷史\n` +
                  `· 自選股名單\n` +
                  `· 免責聲明折疊狀態\n\n` +
                  `此動作無法還原，確定繼續？`;
                if (confirm(detail)) {
                  resetAllStockData();
                  location.reload();
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border bg-gray-800 text-gray-400 border-gray-700 hover:text-rose-300 hover:border-rose-800 hover:bg-rose-900/20 transition-colors whitespace-nowrap"
              title="清除本機所有股票工具資料"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">重置工具</span>
            </button>
            <button
              onClick={() => {
                const next = !advancedMode;
                setAdvancedMode(next);
                if (!next && (subTab === 'opinion' || subTab === 'backtest' || subTab === 'indicators' || subTab === 'pair')) {
                  setSubTab('industry');
                }
              }}
              title={`進階模式：${advancedMode ? '開' : '關'}（個股觀點 / 回測 / 技術指標）`}
              className={clsx(
                'flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap',
                advancedMode
                  ? 'bg-purple-900/40 text-purple-200 border-purple-700 hover:bg-purple-900/60'
                  : 'bg-gray-800 text-gray-400 border-gray-700 hover:text-gray-200'
              )}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">進階 {advancedMode ? '開' : '關'}</span>
            </button>
          </div>
        </div>

        {advancedMode && (
          <div className="mt-3 px-3 py-2 bg-purple-900/10 border border-purple-900 rounded text-xs text-purple-200">
            進階模式提供更深入的分析工具（個股觀點 / 回測框架 / 技術指標）。
            這些功能不改變免責原則 — 仍為研究輔助，<strong>不構成投資建議</strong>。
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-5xl mx-auto">
          {subTab === 'home' && (
            <HomePanel
              onJumpTab={(tab) => setSubTab(tab)}
              onAnalyzeTicker={(input) => {
                setAdvancedMode(true);
                setSubTab('opinion');
                const t = (input.ticker || input.company).trim();
                const isTW = /^\d{4,6}$/.test(t.replace(/\.tw$/i, ''));
                const isUS = /^[A-Za-z\.\-]{1,8}$/.test(t.replace(/\.us$/i, ''));
                setPendingOpinionCompany(input.company);
                if (input.ticker && (isTW || isUS)) {
                  setPendingOpinionTicker(input.ticker);
                } else if (isTW || isUS) {
                  setPendingOpinionTicker(t);
                }
              }}
            />
          )}
          {subTab === 'industry' && (
            <IndustryAnalysisPanel
              onDrillDownToScreener={handleDrillDownToScreener}
              pendingQuery={pendingIndustryQuery}
              onPendingConsumed={() => setPendingIndustryQuery(null)}
            />
          )}
          {subTab === 'screener' && (
            <StockScreenerPanel
              onDrillDownToOpinion={handleDrillDownToOpinion}
              pendingQuery={pendingScreenerQuery}
              onPendingConsumed={() => setPendingScreenerQuery(null)}
            />
          )}
          {subTab === 'watchlist' && (
            <WatchlistPanel
              onSendToOpinion={handleDrillDownToOpinion}
              onSendToIndicators={handleSendToIndicators}
            />
          )}
          {subTab === 'momentum' && <MomentumPanel />}
          {subTab === 'discover' && <DiscoverPanel />}
          {subTab === 'targetgap' && <TargetGapPanel />}
          {subTab === 'analyst' && <AnalystInsightsPanel />}
          {subTab === 'ptt' && <PttSentimentPanel />}
          {subTab === 'threads' && <ThreadsSentimentPanel />}
          {subTab === 'macro' && <MacroPanel />}
          {subTab === 'earnings' && <EarningsPanel />}
          {subTab === 'heatmap' && <SectorHeatmapPanel />}
          {subTab === 'pair' && <PairTradingPanel />}
          {subTab === 'opinion' && (
            <StockOpinionPanel
              pendingCompany={pendingOpinionCompany}
              pendingTicker={pendingOpinionTicker}
              pendingRegion={pendingOpinionRegion}
              onPendingConsumed={() => {
                setPendingOpinionCompany(null);
                setPendingOpinionTicker(null);
                setPendingOpinionRegion(null);
              }}
            />
          )}
          {subTab === 'backtest' && (
            <BacktestPlanPanel
              pendingQuery={pendingBacktestQuery}
              onPendingConsumed={() => setPendingBacktestQuery(null)}
            />
          )}
          {subTab === 'indicators' && (
            <TechnicalIndicatorsPanel
              pendingTicker={pendingIndicatorTicker}
              onPendingConsumed={() => setPendingIndicatorTicker(null)}
            />
          )}
        </div>
      </div>

      {/* Active tab indicator (suppress unused warning) */}
      <div className="hidden">{activeTabConfig.label}</div>

      <ShortcutsOverlay open={showShortcuts} onClose={() => setShowShortcuts(false)} />
    </div>
  );
}

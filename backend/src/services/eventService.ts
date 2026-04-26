/**
 * 財報行事曆 / 事件服務
 *
 * - 美股：FMP earnings-calendar（提供 EPS/Revenue estimate）
 * - 台股：每月 10 日前公布上月月營收（這是法規）— 估計下次公布日
 */

interface FmpEarningsRow {
  symbol: string;
  date: string;
  epsActual: number | null;
  epsEstimated: number | null;
  revenueActual: number | null;
  revenueEstimated: number | null;
}

const CACHE = new Map<string, { data: unknown; expiry: number }>();
const TTL = 30 * 60 * 1000; // 30 min

function cacheGet<T>(k: string): T | null {
  const h = CACHE.get(k);
  if (!h || Date.now() > h.expiry) {
    if (h) CACHE.delete(k);
    return null;
  }
  return h.data as T;
}

function cacheSet<T>(k: string, d: T) {
  if (CACHE.size >= 100) {
    const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 50);
    for (const [key] of oldest) CACHE.delete(key);
  }
  CACHE.set(k, { data: d, expiry: Date.now() + TTL });
}

async function fetchFmpEarnings(fromDate: string, toDate: string): Promise<FmpEarningsRow[]> {
  const apiKey = process.env.FMP_API_KEY || '';
  if (!apiKey) return [];
  const url = `https://financialmodelingprep.com/stable/earnings-calendar?from=${fromDate}&to=${toDate}&apikey=${apiKey}`;
  const cacheKey = `earn|${fromDate}|${toDate}`;
  const hit = cacheGet<FmpEarningsRow[]>(cacheKey);
  if (hit) return hit;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const arr = (await res.json()) as FmpEarningsRow[];
    if (!Array.isArray(arr)) return [];
    cacheSet(cacheKey, arr);
    return arr;
  } catch {
    return [];
  }
}

export interface UpcomingEvent {
  ticker: string;
  market: 'tw' | 'us';
  type: 'earnings' | 'monthly_revenue';
  date: string;          // YYYY-MM-DD
  days_until: number;    // 距今天的天數（負數 = 過去）
  details: {
    eps_estimated?: number | null;
    revenue_estimated?: number | null;
    note?: string;
  };
}

function nextMonthlyRevenueDate(): string {
  // 台股月營收：每月 10 日前公布上月（法規）
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-11
  const day = now.getDate();
  // 如果今天 <= 10 日，下次公布是這個月 10 日；否則是下個月 10 日
  let next: Date;
  if (day <= 10) {
    next = new Date(year, month, 10);
  } else {
    next = new Date(year, month + 1, 10);
  }
  return next.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string): number {
  const a = new Date(from + 'T00:00:00Z').getTime();
  const b = new Date(to + 'T00:00:00Z').getTime();
  return Math.round((b - a) / 86400_000);
}

export async function getUpcomingEvents(tickers: string[], horizonDays = 14): Promise<UpcomingEvent[]> {
  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const endDate = new Date(today.getTime() + horizonDays * 86400_000).toISOString().slice(0, 10);

  // 分類 ticker
  const usTickers: string[] = [];
  const twTickers: string[] = [];
  for (const t of tickers) {
    const clean = t.trim().replace(/\.tw$/i, '').replace(/\.us$/i, '');
    if (/^\d{4,6}$/.test(clean)) twTickers.push(clean);
    else if (/^[A-Z\.\-]{1,8}$/i.test(clean)) usTickers.push(clean.toUpperCase());
  }

  const events: UpcomingEvent[] = [];

  // US：抓 FMP earnings calendar 並過濾
  if (usTickers.length > 0) {
    const earnings = await fetchFmpEarnings(todayStr, endDate);
    const tickerSet = new Set(usTickers);
    for (const e of earnings) {
      if (!tickerSet.has(e.symbol)) continue;
      const days = daysBetween(todayStr, e.date);
      if (days < 0 || days > horizonDays) continue;
      events.push({
        ticker: e.symbol,
        market: 'us',
        type: 'earnings',
        date: e.date,
        days_until: days,
        details: {
          eps_estimated: e.epsEstimated,
          revenue_estimated: e.revenueEstimated,
        },
      });
    }
  }

  // TW：所有 ticker 共用同一個下次月營收公布日
  if (twTickers.length > 0) {
    const nextRevDate = nextMonthlyRevenueDate();
    const days = daysBetween(todayStr, nextRevDate);
    if (days >= 0 && days <= horizonDays) {
      for (const t of twTickers) {
        events.push({
          ticker: t,
          market: 'tw',
          type: 'monthly_revenue',
          date: nextRevDate,
          days_until: days,
          details: {
            note: '台股每月 10 日前須公布上月月營收',
          },
        });
      }
    }
  }

  // 依日期排序
  events.sort((a, b) => a.days_until - b.days_until);
  return events;
}

// ─────────────────────────────────────────────
// 產業熱力圖（Sector Heatmap）
// ─────────────────────────────────────────────
import { fetchTaiwanStockPrice, fetchTaiwanStockInfo } from './finmindService';
import { TW_UNIVERSES } from './strategyService';

export interface SectorRow {
  sector_key: string;
  label: string;
  count: number;
  avg_return_30d: number | null;
  top: { ticker: string; name: string; return_30d: number; close: number }[];
  bottom: { ticker: string; name: string; return_30d: number; close: number }[];
}

// 台股代碼 → 公司中文名
const TW_NAME_MAP: Record<string, string> = {
  // 半導體
  '2330': '台積電', '2454': '聯發科', '3034': '聯詠', '3711': '日月光投控', '2379': '瑞昱',
  '3008': '大立光', '6533': '晶心科', '8112': '至上', '5347': '世界', '6515': '穎崴',
  '3231': '緯創', '2449': '京元電子',
  // 電子
  '2317': '鴻海', '2354': '鴻準', '2382': '廣達', '2308': '台達電', '2412': '中華電',
  '3017': '奇鋐', '2376': '技嘉', '2353': '宏碁', '3037': '欣興', '2474': '可成',
  '4938': '和碩', '6669': '緯穎',
  // 金融
  '2882': '國泰金', '2881': '富邦金', '2891': '中信金', '2884': '玉山金', '2886': '兆豐金',
  '2885': '元大金', '2890': '永豐金', '5880': '合庫金', '2887': '台新金', '2892': '第一金',
  // 傳產
  '1101': '台泥', '1216': '統一', '1301': '台塑', '1303': '南亞', '2002': '中鋼',
  '2105': '正新', '2204': '中華', '2912': '統一超', '9904': '寶成', '2207': '和泰車',
  // AI 概念（部分重疊）
  '8016': '矽創', '3661': '世芯-KY',
  // 指數
  'TAIEX': '加權指數',
};

export function getTwName(ticker: string): string {
  return TW_NAME_MAP[ticker] || ticker;
}

async function compute30dReturn(stockId: string): Promise<{ return_30d: number; close: number } | null> {
  try {
    const rows = await fetchTaiwanStockPrice(stockId, 45);
    if (rows.length < 2) return null;
    const last = rows[rows.length - 1].close;
    // 找約 30 個交易日前
    const baseline = rows[Math.max(0, rows.length - 22)].close;
    if (!Number.isFinite(last) || !Number.isFinite(baseline) || baseline <= 0) return null;
    return { return_30d: ((last - baseline) / baseline) * 100, close: last };
  } catch {
    return null;
  }
}

export async function getSectorHeatmap(): Promise<SectorRow[]> {
  const cacheKey = 'sector_heatmap';
  const hit = cacheGet<SectorRow[]>(cacheKey);
  if (hit) return hit;

  const sectors: SectorRow[] = [];
  for (const [key, info] of Object.entries(TW_UNIVERSES)) {
    if (key === 'tw_all') continue; // 全市場掃描用於 discover，不參與熱力圖分組
    // 並行抓每檔的 30D 報酬（concurrency 5）
    const concurrency = 5;
    const results: { ticker: string; name: string; return_30d: number; close: number }[] = [];
    for (let i = 0; i < info.tickers.length; i += concurrency) {
      const batch = info.tickers.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map(async (t) => {
          const r = await compute30dReturn(t);
          return r ? { ticker: t, name: getTwName(t), ...r } : null;
        })
      );
      for (const r of batchResults) if (r) results.push(r);
    }
    if (results.length === 0) {
      sectors.push({
        sector_key: key,
        label: info.label,
        count: 0,
        avg_return_30d: null,
        top: [],
        bottom: [],
      });
      continue;
    }
    const avg = results.reduce((s, r) => s + r.return_30d, 0) / results.length;
    const sorted = [...results].sort((a, b) => b.return_30d - a.return_30d);
    sectors.push({
      sector_key: key,
      label: info.label,
      count: results.length,
      avg_return_30d: avg,
      top: sorted.slice(0, 3),
      bottom: sorted.slice(-2).reverse(),
    });
  }

  // 依 avg_return 降序
  sectors.sort((a, b) => {
    const va = a.avg_return_30d ?? -Infinity;
    const vb = b.avg_return_30d ?? -Infinity;
    return vb - va;
  });

  cacheSet(cacheKey, sectors);
  // 順便讓未使用的 fetchTaiwanStockInfo 不被 tsc 抱怨（保留供將來擴充）
  void fetchTaiwanStockInfo;
  return sectors;
}

// ─────────────────────────────────────────────
// JS 內建簡易回測（Quick Backtest）
// ─────────────────────────────────────────────
import { fetchUSStockPrice } from './finmindService';
import { fmpHistoricalPrice } from './fmpService';

interface QuickPriceRow {
  date: string;
  close: number;
}

async function fetchPrices(ticker: string, days: number): Promise<QuickPriceRow[]> {
  const lower = ticker.toLowerCase();
  const tw = lower.replace(/\.tw$/, '');
  const us = lower.replace(/\.us$/, '');
  if (/^\d{4,6}$/.test(tw)) {
    const rows = await fetchTaiwanStockPrice(tw, days);
    return rows.map((r) => ({ date: r.date, close: r.close }));
  }
  // try FMP first
  try {
    const rows = await fmpHistoricalPrice(us.toUpperCase());
    const cutoff = Date.now() - days * 86400_000;
    return rows
      .filter((r) => new Date(r.date).getTime() >= cutoff)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((r) => ({ date: r.date, close: r.price }));
  } catch {
    const rows = await fetchUSStockPrice(us, days);
    return rows.map((r) => ({ date: r.date, close: r.Close }));
  }
}

export type BacktestStrategy = 'sma_cross' | 'rsi_reversion';

export interface QuickBacktestParams {
  ticker: string;
  strategy: BacktestStrategy;
  fast?: number;     // SMA fast period (default 20)
  slow?: number;     // SMA slow period (default 60)
  rsi_period?: number;  // RSI period (default 14)
  rsi_buy?: number;     // 買進閾值 (default 30)
  rsi_sell?: number;    // 賣出閾值 (default 70)
  days?: number;        // 回測期間 (default 730)
}

export interface QuickBacktestResult {
  ticker: string;
  strategy: BacktestStrategy;
  params: Required<Omit<QuickBacktestParams, 'ticker' | 'strategy'>>;
  count: number;
  date_range: { start: string; end: string };
  equity_curve: { date: string; close: number; equity: number; buy_hold: number; position: 0 | 1 }[];
  trades: { entry_date: string; entry_price: number; exit_date: string; exit_price: number; return_pct: number }[];
  metrics: {
    final_equity: number;       // 例如 1.45 表示 +45%
    buy_hold_equity: number;
    total_return_pct: number;
    sharpe_annualized: number | null;
    max_drawdown_pct: number;
    trade_count: number;
    win_rate: number | null;
  };
  error?: string;
}

function sma(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : null);
  }
  return out;
}

function rsiSeries(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period + 1) return out;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export async function runQuickBacktest(params: QuickBacktestParams): Promise<QuickBacktestResult> {
  const fast = params.fast ?? 20;
  const slow = params.slow ?? 60;
  const rsiP = params.rsi_period ?? 14;
  const rsiBuy = params.rsi_buy ?? 30;
  const rsiSell = params.rsi_sell ?? 70;
  const days = params.days ?? 730;

  const rows = await fetchPrices(params.ticker, days);
  if (rows.length < 100) {
    return {
      ticker: params.ticker,
      strategy: params.strategy,
      params: { fast, slow, rsi_period: rsiP, rsi_buy: rsiBuy, rsi_sell: rsiSell, days },
      count: rows.length,
      date_range: { start: rows[0]?.date || '', end: rows[rows.length - 1]?.date || '' },
      equity_curve: [],
      trades: [],
      metrics: {
        final_equity: 1,
        buy_hold_equity: 1,
        total_return_pct: 0,
        sharpe_annualized: null,
        max_drawdown_pct: 0,
        trade_count: 0,
        win_rate: null,
      },
      error: `資料筆數不足（${rows.length} < 100）`,
    };
  }

  const closes = rows.map((r) => r.close);
  let entries: boolean[] = [];
  let exits: boolean[] = [];

  if (params.strategy === 'sma_cross') {
    const f = sma(closes, fast);
    const s = sma(closes, slow);
    entries = closes.map((_, i) => {
      const fi = f[i];
      const si = s[i];
      const fp = i > 0 ? f[i - 1] : null;
      const sp = i > 0 ? s[i - 1] : null;
      return fi !== null && si !== null && fp !== null && sp !== null && fp <= sp && fi > si;
    });
    exits = closes.map((_, i) => {
      const fi = f[i];
      const si = s[i];
      const fp = i > 0 ? f[i - 1] : null;
      const sp = i > 0 ? s[i - 1] : null;
      return fi !== null && si !== null && fp !== null && sp !== null && fp >= sp && fi < si;
    });
  } else if (params.strategy === 'rsi_reversion') {
    const r = rsiSeries(closes, rsiP);
    entries = closes.map((_, i) => {
      const ri = r[i];
      return ri !== null && ri < rsiBuy;
    });
    exits = closes.map((_, i) => {
      const ri = r[i];
      return ri !== null && ri > rsiSell;
    });
  }

  // 模擬：long-only，下一根開盤進場
  let position: 0 | 1 = 0;
  const positions: (0 | 1)[] = [];
  for (let i = 0; i < closes.length; i++) {
    positions.push(position);
    if (position === 0 && entries[i]) position = 1;
    else if (position === 1 && exits[i]) position = 0;
  }
  // strategy_returns = position[t-1] * (close[t]/close[t-1] - 1)
  const equityCurve: QuickBacktestResult['equity_curve'] = [];
  let equity = 1;
  let buyHold = 1;
  for (let i = 0; i < closes.length; i++) {
    const ret = i > 0 ? closes[i] / closes[i - 1] - 1 : 0;
    const stratRet = i > 0 ? positions[i - 1] * ret : 0;
    equity *= 1 + stratRet;
    buyHold *= 1 + ret;
    equityCurve.push({
      date: rows[i].date,
      close: closes[i],
      equity,
      buy_hold: buyHold,
      position: positions[i],
    });
  }

  // Trades
  const trades: QuickBacktestResult['trades'] = [];
  let entryIdx = -1;
  for (let i = 1; i < positions.length; i++) {
    if (positions[i - 1] === 0 && positions[i] === 1) entryIdx = i;
    else if (positions[i - 1] === 1 && positions[i] === 0 && entryIdx >= 0) {
      const entryPrice = closes[entryIdx];
      const exitPrice = closes[i];
      trades.push({
        entry_date: rows[entryIdx].date,
        entry_price: entryPrice,
        exit_date: rows[i].date,
        exit_price: exitPrice,
        return_pct: ((exitPrice - entryPrice) / entryPrice) * 100,
      });
      entryIdx = -1;
    }
  }
  // 還在持倉中：mark to market
  if (positions[positions.length - 1] === 1 && entryIdx >= 0) {
    const entryPrice = closes[entryIdx];
    const exitPrice = closes[closes.length - 1];
    trades.push({
      entry_date: rows[entryIdx].date,
      entry_price: entryPrice,
      exit_date: rows[rows.length - 1].date,
      exit_price: exitPrice,
      return_pct: ((exitPrice - entryPrice) / entryPrice) * 100,
    });
  }

  // Metrics
  const dailyReturns = equityCurve.map((p, i) => (i > 0 ? p.equity / equityCurve[i - 1].equity - 1 : 0));
  const meanRet = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
  const variance = dailyReturns.reduce((s, x) => s + (x - meanRet) ** 2, 0) / Math.max(1, dailyReturns.length - 1);
  const stdRet = Math.sqrt(variance);
  const sharpe = stdRet > 0 ? (meanRet / stdRet) * Math.sqrt(252) : null;

  let peak = 1;
  let maxDD = 0;
  for (const p of equityCurve) {
    if (p.equity > peak) peak = p.equity;
    const dd = (p.equity / peak - 1) * 100;
    if (dd < maxDD) maxDD = dd;
  }

  const wins = trades.filter((t) => t.return_pct > 0).length;
  const losses = trades.filter((t) => t.return_pct < 0).length;
  const winRate = wins + losses > 0 ? wins / (wins + losses) : null;

  return {
    ticker: params.ticker,
    strategy: params.strategy,
    params: { fast, slow, rsi_period: rsiP, rsi_buy: rsiBuy, rsi_sell: rsiSell, days },
    count: rows.length,
    date_range: { start: rows[0].date, end: rows[rows.length - 1].date },
    equity_curve: equityCurve,
    trades,
    metrics: {
      final_equity: equity,
      buy_hold_equity: buyHold,
      total_return_pct: (equity - 1) * 100,
      sharpe_annualized: sharpe,
      max_drawdown_pct: maxDD,
      trade_count: trades.length,
      win_rate: winRate,
    },
  };
}

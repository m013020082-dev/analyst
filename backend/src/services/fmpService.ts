/**
 * Financial Modeling Prep (FMP) 美股資料服務
 *
 * 補完美股 fundamentals — 與 FinMind 台股摘要對稱。
 * Doc：https://financialmodelingprep.com/developer/docs/stable
 *
 * Token：環境變數 FMP_API_KEY
 * Free tier：250 calls/day，annual ratios/key-metrics + quarterly income-statement
 */

const BASE = 'https://financialmodelingprep.com/stable';

function getKey(): string {
  const k = process.env.FMP_API_KEY || '';
  if (!k) throw new Error('FMP_API_KEY 未設定');
  return k;
}

async function fmpFetch<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const usp = new URLSearchParams({ ...params, apikey: getKey() });
  const url = `${BASE}/${path}?${usp.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`FMP ${path} HTTP ${res.status}`);
  const json = (await res.json()) as T | { 'Error Message'?: string };
  if (json && typeof json === 'object' && 'Error Message' in json) {
    throw new Error(`FMP ${path}: ${(json as Record<string, string>)['Error Message']}`);
  }
  return json as T;
}

// 5min in-memory cache
const CACHE = new Map<string, { data: unknown; expiry: number }>();
const TTL = 5 * 60 * 1000;
function cacheGet<T>(k: string): T | null {
  const h = CACHE.get(k);
  if (!h || Date.now() > h.expiry) {
    if (h) CACHE.delete(k);
    return null;
  }
  return h.data as T;
}
function cacheSet<T>(k: string, d: T) {
  if (CACHE.size >= 200) {
    const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 100);
    for (const [key] of oldest) CACHE.delete(key);
  }
  CACHE.set(k, { data: d, expiry: Date.now() + TTL });
}

// ─── Endpoints ───
export interface FmpProfile {
  symbol: string;
  companyName: string;
  price: number;
  marketCap: number;
  beta: number;
  range: string;
  exchange: string;
  industry: string;
  sector: string;
  description: string;
  ceo: string;
  fullTimeEmployees: string;
  website: string;
}

export interface FmpQuote {
  symbol: string;
  name: string;
  price: number;
  changePercentage: number;
  change: number;
  volume: number;
  dayLow: number;
  dayHigh: number;
  yearHigh: number;
  yearLow: number;
  marketCap: number;
  priceAvg50: number;
  priceAvg200: number;
  exchange: string;
  open: number;
  previousClose: number;
}

export interface FmpIncomeStatement {
  date: string;
  symbol: string;
  reportedCurrency: string;
  fiscalYear: string;
  period: string;
  revenue: number;
  costOfRevenue: number;
  grossProfit: number;
  operatingIncome: number;
  netIncome: number;
  eps: number;
  epsDiluted: number;
}

export interface FmpKeyMetricsAnnual {
  symbol: string;
  date: string;
  fiscalYear: string;
  period: string;
  marketCap: number;
  enterpriseValue: number;
  evToSales: number;
  evToOperatingCashFlow: number;
  evToFreeCashFlow: number;
  evToEBITDA: number;
  currentRatio: number;
  freeCashFlowPerShare: number;
  returnOnEquity?: number;
  returnOnAssets?: number;
  returnOnInvestedCapital?: number;
}

export interface FmpRatiosAnnual {
  symbol: string;
  date: string;
  fiscalYear: string;
  period: string;
  grossProfitMargin: number;
  operatingProfitMargin: number;
  netProfitMargin: number;
  priceToEarningsRatio?: number;
  debtToEquityRatio?: number;
  dividendYieldPercentage?: number;
}

export async function fmpProfile(symbol: string): Promise<FmpProfile | null> {
  const key = `profile|${symbol}`;
  const hit = cacheGet<FmpProfile | null>(key);
  if (hit !== null) return hit;
  const arr = await fmpFetch<FmpProfile[]>('profile', { symbol });
  const p = Array.isArray(arr) && arr[0] ? arr[0] : null;
  cacheSet(key, p);
  return p;
}

// 分析師目標價共識（high/low/mean/median）
export interface FmpPriceTargetConsensus {
  symbol: string;
  targetHigh: number;
  targetLow: number;
  targetConsensus: number; // mean
  targetMedian: number;
}

export async function fmpPriceTargetConsensus(symbol: string): Promise<FmpPriceTargetConsensus | null> {
  const key = `pt-consensus|${symbol}`;
  const hit = cacheGet<FmpPriceTargetConsensus>(key);
  if (hit) return hit;
  try {
    const arr = await fmpFetch<FmpPriceTargetConsensus[]>('price-target-consensus', { symbol });
    const r = Array.isArray(arr) && arr[0] ? arr[0] : null;
    if (r) cacheSet(key, r); // 只 cache 成功 response，避免 transient empty 卡住
    return r;
  } catch {
    return null;
  }
}

export async function fmpQuote(symbol: string): Promise<FmpQuote | null> {
  const key = `quote|${symbol}`;
  const hit = cacheGet<FmpQuote | null>(key);
  if (hit !== null) return hit;
  const arr = await fmpFetch<FmpQuote[]>('quote', { symbol });
  const q = Array.isArray(arr) && arr[0] ? arr[0] : null;
  cacheSet(key, q);
  return q;
}

export async function fmpIncomeStatementsQuarterly(
  symbol: string,
  limit = 5
): Promise<FmpIncomeStatement[]> {
  // Free tier: limit max 5
  const cappedLimit = Math.min(limit, 5);
  const key = `income|${symbol}|${cappedLimit}`;
  const hit = cacheGet<FmpIncomeStatement[]>(key);
  if (hit) return hit;
  const arr = await fmpFetch<FmpIncomeStatement[]>('income-statement', {
    symbol,
    period: 'quarter',
    limit: String(cappedLimit),
  });
  cacheSet(key, arr);
  return arr;
}

export async function fmpKeyMetricsAnnual(
  symbol: string,
  limit = 3
): Promise<FmpKeyMetricsAnnual[]> {
  const key = `metrics|${symbol}|${limit}`;
  const hit = cacheGet<FmpKeyMetricsAnnual[]>(key);
  if (hit) return hit;
  const arr = await fmpFetch<FmpKeyMetricsAnnual[]>('key-metrics', {
    symbol,
    period: 'annual',
    limit: String(limit),
  });
  cacheSet(key, arr);
  return arr;
}

export interface FmpHistoricalLight {
  symbol: string;
  date: string;
  price: number;
  volume: number;
}

export async function fmpHistoricalPrice(symbol: string): Promise<FmpHistoricalLight[]> {
  const key = `hist|${symbol}`;
  const hit = cacheGet<FmpHistoricalLight[]>(key);
  if (hit) return hit;
  const arr = await fmpFetch<FmpHistoricalLight[]>('historical-price-eod/light', { symbol });
  cacheSet(key, arr);
  return arr;
}

export async function fmpRatiosAnnual(symbol: string, limit = 3): Promise<FmpRatiosAnnual[]> {
  const key = `ratios|${symbol}|${limit}`;
  const hit = cacheGet<FmpRatiosAnnual[]>(key);
  if (hit) return hit;
  const arr = await fmpFetch<FmpRatiosAnnual[]>('ratios', {
    symbol,
    period: 'annual',
    limit: String(limit),
  });
  cacheSet(key, arr);
  return arr;
}

// ─── 整合摘要 ───
export interface USStockSummary {
  symbol: string;
  company_name: string;
  exchange: string;
  industry: string;
  sector: string;
  latest: {
    price: number;
    change_pct: number;
    volume: number;
    year_high: number;
    year_low: number;
    market_cap: number;
    avg_50: number;
    avg_200: number;
  } | null;
  quarterly_income: Array<{
    period: string;
    date: string;
    revenue: number;
    gross_profit: number;
    operating_income: number;
    net_income: number;
    eps: number;
  }>;
  annual_metrics: Array<{
    fiscal_year: string;
    market_cap: number;
    pe: number | null;
    roe: number | null;
    gross_margin: number | null;
    net_margin: number | null;
    debt_to_equity: number | null;
  }>;
  data_source: 'fmp';
  fetched_at: string;
}

export async function getUSStockSummary(symbol: string): Promise<USStockSummary> {
  const sym = symbol.toUpperCase();
  const [profile, quote, income, metrics, ratios] = await Promise.all([
    fmpProfile(sym).catch(() => null),
    fmpQuote(sym).catch(() => null),
    fmpIncomeStatementsQuarterly(sym, 5).catch(() => []),
    fmpKeyMetricsAnnual(sym, 3).catch(() => []),
    fmpRatiosAnnual(sym, 3).catch(() => []),
  ]);

  // Merge metrics + ratios by fiscalYear
  const byYear = new Map<string, USStockSummary['annual_metrics'][number]>();
  for (const m of metrics) {
    byYear.set(m.fiscalYear, {
      fiscal_year: m.fiscalYear,
      market_cap: m.marketCap,
      pe: null,
      roe: m.returnOnEquity ?? null,
      gross_margin: null,
      net_margin: null,
      debt_to_equity: null,
    });
  }
  for (const r of ratios) {
    const ent = byYear.get(r.fiscalYear) || {
      fiscal_year: r.fiscalYear,
      market_cap: 0,
      pe: null,
      roe: null,
      gross_margin: null,
      net_margin: null,
      debt_to_equity: null,
    };
    ent.pe = r.priceToEarningsRatio ?? null;
    ent.gross_margin = r.grossProfitMargin ?? null;
    ent.net_margin = r.netProfitMargin ?? null;
    ent.debt_to_equity = r.debtToEquityRatio ?? null;
    byYear.set(r.fiscalYear, ent);
  }

  return {
    symbol: sym,
    company_name: profile?.companyName || quote?.name || sym,
    exchange: profile?.exchange || quote?.exchange || '',
    industry: profile?.industry || '',
    sector: profile?.sector || '',
    latest: quote
      ? {
          price: quote.price,
          change_pct: quote.changePercentage,
          volume: quote.volume,
          year_high: quote.yearHigh,
          year_low: quote.yearLow,
          market_cap: quote.marketCap,
          avg_50: quote.priceAvg50,
          avg_200: quote.priceAvg200,
        }
      : null,
    quarterly_income: income.map((i) => ({
      period: `${i.fiscalYear}${i.period}`,
      date: i.date,
      revenue: i.revenue,
      gross_profit: i.grossProfit,
      operating_income: i.operatingIncome,
      net_income: i.netIncome,
      eps: i.eps,
    })),
    annual_metrics: [...byYear.values()].sort((a, b) => (a.fiscal_year < b.fiscal_year ? 1 : -1)),
    data_source: 'fmp',
    fetched_at: new Date().toISOString(),
  };
}

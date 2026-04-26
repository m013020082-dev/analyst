/**
 * FinMind 台股資料服務
 *
 * 使用 FinMind v4 API 抓取真實財報、月營收、股價、基本資料。
 * 主要服務台股；美股使用 USStockPrice 作為參考。
 *
 * Token：環境變數 FINMIND_TOKEN
 * Doc：https://finmindtrade.com/analysis/#/data/get
 */

const BASE = 'https://api.finmindtrade.com/api/v4/data';

interface FinMindResponse<T> {
  msg: string;
  status: number;
  data: T[];
}

function getToken(): string {
  const t = process.env.FINMIND_TOKEN || '';
  if (!t) throw new Error('FINMIND_TOKEN 未設定');
  return t;
}

async function fetchDataset<T>(
  dataset: string,
  params: Record<string, string>
): Promise<T[]> {
  const usp = new URLSearchParams({ dataset, ...params, token: getToken() });
  const url = `${BASE}?${usp.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`FinMind ${dataset} HTTP ${res.status}`);
  const json = (await res.json()) as FinMindResponse<T>;
  if (json.status !== 200) throw new Error(`FinMind ${dataset}: ${json.msg}`);
  return json.data || [];
}

// ─────────────────────────────────────────────
// In-memory cache（同 ticker+endpoint 5min TTL）
// ─────────────────────────────────────────────
interface CacheEntry<T> {
  data: T;
  expiry: number;
}
const CACHE = new Map<string, CacheEntry<unknown>>();
const TTL = 5 * 60 * 1000;

function cacheGet<T>(key: string): T | null {
  const hit = CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiry) {
    CACHE.delete(key);
    return null;
  }
  return hit.data as T;
}

function cacheSet<T>(key: string, data: T) {
  if (CACHE.size >= 200) {
    const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 100);
    for (const [k] of oldest) CACHE.delete(k);
  }
  CACHE.set(key, { data, expiry: Date.now() + TTL });
}

// ─────────────────────────────────────────────
// 月營收
// ─────────────────────────────────────────────
export interface MonthRevenueRow {
  date: string;
  stock_id: string;
  country: string;
  revenue: number;
  revenue_month: number;
  revenue_year: number;
}

export async function fetchMonthRevenue(stockId: string, monthsBack = 24): Promise<MonthRevenueRow[]> {
  const key = `revenue|${stockId}|${monthsBack}`;
  const hit = cacheGet<MonthRevenueRow[]>(key);
  if (hit) return hit;

  const start = new Date();
  start.setMonth(start.getMonth() - monthsBack);
  const startDate = start.toISOString().slice(0, 10);
  const data = await fetchDataset<MonthRevenueRow>('TaiwanStockMonthRevenue', {
    data_id: stockId,
    start_date: startDate,
  });
  cacheSet(key, data);
  return data;
}

// ─────────────────────────────────────────────
// 季度財報
// ─────────────────────────────────────────────
export interface FinancialStatementRow {
  date: string;
  stock_id: string;
  type: string;
  value: number;
  origin_name: string;
}

export async function fetchFinancialStatements(
  stockId: string,
  yearsBack = 3
): Promise<FinancialStatementRow[]> {
  const key = `fin|${stockId}|${yearsBack}`;
  const hit = cacheGet<FinancialStatementRow[]>(key);
  if (hit) return hit;

  const start = new Date();
  start.setFullYear(start.getFullYear() - yearsBack);
  const startDate = start.toISOString().slice(0, 10);
  const data = await fetchDataset<FinancialStatementRow>('TaiwanStockFinancialStatements', {
    data_id: stockId,
    start_date: startDate,
  });
  cacheSet(key, data);
  return data;
}

// ─────────────────────────────────────────────
// 日 K 線
// ─────────────────────────────────────────────
export interface PriceRow {
  date: string;
  stock_id: string;
  Trading_Volume: number;
  Trading_money: number;
  open: number;
  max: number;
  min: number;
  close: number;
  spread: number;
  Trading_turnover: number;
}

export async function fetchTaiwanStockPrice(stockId: string, daysBack = 365): Promise<PriceRow[]> {
  const key = `price|${stockId}|${daysBack}`;
  const hit = cacheGet<PriceRow[]>(key);
  if (hit) return hit;

  const start = new Date();
  start.setDate(start.getDate() - daysBack);
  const startDate = start.toISOString().slice(0, 10);
  const data = await fetchDataset<PriceRow>('TaiwanStockPrice', {
    data_id: stockId,
    start_date: startDate,
  });
  cacheSet(key, data);
  return data;
}

// ─────────────────────────────────────────────
// 美股日線（參考用）
// ─────────────────────────────────────────────
export interface USPriceRow {
  date: string;
  stock_id: string;
  Open: number;
  High: number;
  Low: number;
  Close: number;
  Adj_Close: number;
  Volume: number;
}

export async function fetchUSStockPrice(stockId: string, daysBack = 365): Promise<USPriceRow[]> {
  const key = `usprice|${stockId}|${daysBack}`;
  const hit = cacheGet<USPriceRow[]>(key);
  if (hit) return hit;

  const start = new Date();
  start.setDate(start.getDate() - daysBack);
  const startDate = start.toISOString().slice(0, 10);
  const data = await fetchDataset<USPriceRow>('USStockPrice', {
    data_id: stockId.toUpperCase(),
    start_date: startDate,
  });
  cacheSet(key, data);
  return data;
}

// ─────────────────────────────────────────────
// 基本資訊
// ─────────────────────────────────────────────
export interface StockInfoRow {
  industry_category: string;
  stock_id: string;
  stock_name: string;
  type: string;
  date: string;
}

export async function fetchTaiwanStockInfo(stockId?: string): Promise<StockInfoRow[]> {
  const key = `info|${stockId || 'all'}`;
  const hit = cacheGet<StockInfoRow[]>(key);
  if (hit) return hit;

  const params: Record<string, string> = {};
  if (stockId) params.data_id = stockId;
  const data = await fetchDataset<StockInfoRow>('TaiwanStockInfo', params);
  cacheSet(key, data);
  return data;
}

// ─────────────────────────────────────────────
// 整合摘要：給個股觀點面板用，一次拿關鍵真實數據
// ─────────────────────────────────────────────
export interface StockSummary {
  stock_id: string;
  stock_name: string;
  industry_category: string;
  latest_close: { date: string; close: number; volume: number } | null;
  recent_revenue: Array<{
    date: string;
    revenue: number;       // 元
    revenue_yoy: number | null;  // 與去年同月比較 %
  }>;
  key_financials: Array<{
    date: string;
    period: string;
    items: Record<string, number>;  // EPS, Revenue, GrossProfit, NetIncome, etc.
  }>;
  data_source: 'finmind';
  fetched_at: string;
}

const FINANCIAL_KEYS = [
  'EPS',
  'Revenue',
  'GrossProfit',
  'OperatingIncome',
  'IncomeAfterTaxes',
  'TotalAssets',
  'TotalEquity',
];

export async function getTaiwanStockSummary(stockId: string): Promise<StockSummary> {
  const [info, price, revenue, financials] = await Promise.all([
    fetchTaiwanStockInfo(stockId),
    fetchTaiwanStockPrice(stockId, 30),
    fetchMonthRevenue(stockId, 24),
    fetchFinancialStatements(stockId, 3),
  ]);

  const baseInfo = info[0] || { stock_id: stockId, stock_name: stockId, industry_category: '' };
  const latestPrice = price.length > 0 ? price[price.length - 1] : null;

  // 月營收 + YoY
  const recentRevenue = revenue
    .slice(-12)
    .reverse()
    .map((r) => {
      const yearAgo = revenue.find(
        (x) => x.revenue_year === r.revenue_year - 1 && x.revenue_month === r.revenue_month
      );
      const yoy = yearAgo && yearAgo.revenue > 0 ? ((r.revenue - yearAgo.revenue) / yearAgo.revenue) * 100 : null;
      return { date: r.date, revenue: r.revenue, revenue_yoy: yoy };
    });

  // 把 financial statements 整理成「期別 → 項目 → 值」
  const byDate = new Map<string, Record<string, number>>();
  for (const row of financials) {
    if (!FINANCIAL_KEYS.includes(row.type)) continue;
    if (!byDate.has(row.date)) byDate.set(row.date, {});
    byDate.get(row.date)![row.type] = row.value;
  }
  const keyFinancials = [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 8)
    .map(([date, items]) => {
      const d = new Date(date);
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      const q = Math.ceil(m / 3);
      return { date, period: `${y}Q${q}`, items };
    });

  return {
    stock_id: baseInfo.stock_id,
    stock_name: baseInfo.stock_name,
    industry_category: baseInfo.industry_category,
    latest_close: latestPrice
      ? { date: latestPrice.date, close: latestPrice.close, volume: latestPrice.Trading_Volume }
      : null,
    recent_revenue: recentRevenue,
    key_financials: keyFinancials,
    data_source: 'finmind',
    fetched_at: new Date().toISOString(),
  };
}

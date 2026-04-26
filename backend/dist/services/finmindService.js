"use strict";
/**
 * FinMind 台股資料服務
 *
 * 使用 FinMind v4 API 抓取真實財報、月營收、股價、基本資料。
 * 主要服務台股；美股使用 USStockPrice 作為參考。
 *
 * Token：環境變數 FINMIND_TOKEN
 * Doc：https://finmindtrade.com/analysis/#/data/get
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTaiwanStockSummary = exports.fetchTaiwanStockInfo = exports.fetchUSStockPrice = exports.fetchTaiwanStockPrice = exports.fetchFinancialStatements = exports.fetchMonthRevenue = void 0;
const BASE = 'https://api.finmindtrade.com/api/v4/data';
function getToken() {
    const t = process.env.FINMIND_TOKEN || '';
    if (!t)
        throw new Error('FINMIND_TOKEN 未設定');
    return t;
}
async function fetchDataset(dataset, params) {
    const usp = new URLSearchParams({ dataset, ...params, token: getToken() });
    const url = `${BASE}?${usp.toString()}`;
    const res = await fetch(url);
    if (!res.ok)
        throw new Error(`FinMind ${dataset} HTTP ${res.status}`);
    const json = (await res.json());
    if (json.status !== 200)
        throw new Error(`FinMind ${dataset}: ${json.msg}`);
    return json.data || [];
}
const CACHE = new Map();
const TTL = 5 * 60 * 1000;
function cacheGet(key) {
    const hit = CACHE.get(key);
    if (!hit)
        return null;
    if (Date.now() > hit.expiry) {
        CACHE.delete(key);
        return null;
    }
    return hit.data;
}
function cacheSet(key, data) {
    if (CACHE.size >= 200) {
        const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 100);
        for (const [k] of oldest)
            CACHE.delete(k);
    }
    CACHE.set(key, { data, expiry: Date.now() + TTL });
}
async function fetchMonthRevenue(stockId, monthsBack = 24) {
    const key = `revenue|${stockId}|${monthsBack}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const start = new Date();
    start.setMonth(start.getMonth() - monthsBack);
    const startDate = start.toISOString().slice(0, 10);
    const data = await fetchDataset('TaiwanStockMonthRevenue', {
        data_id: stockId,
        start_date: startDate,
    });
    cacheSet(key, data);
    return data;
}
exports.fetchMonthRevenue = fetchMonthRevenue;
async function fetchFinancialStatements(stockId, yearsBack = 3) {
    const key = `fin|${stockId}|${yearsBack}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const start = new Date();
    start.setFullYear(start.getFullYear() - yearsBack);
    const startDate = start.toISOString().slice(0, 10);
    const data = await fetchDataset('TaiwanStockFinancialStatements', {
        data_id: stockId,
        start_date: startDate,
    });
    cacheSet(key, data);
    return data;
}
exports.fetchFinancialStatements = fetchFinancialStatements;
async function fetchTaiwanStockPrice(stockId, daysBack = 365) {
    const key = `price|${stockId}|${daysBack}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const start = new Date();
    start.setDate(start.getDate() - daysBack);
    const startDate = start.toISOString().slice(0, 10);
    const data = await fetchDataset('TaiwanStockPrice', {
        data_id: stockId,
        start_date: startDate,
    });
    cacheSet(key, data);
    return data;
}
exports.fetchTaiwanStockPrice = fetchTaiwanStockPrice;
async function fetchUSStockPrice(stockId, daysBack = 365) {
    const key = `usprice|${stockId}|${daysBack}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const start = new Date();
    start.setDate(start.getDate() - daysBack);
    const startDate = start.toISOString().slice(0, 10);
    const data = await fetchDataset('USStockPrice', {
        data_id: stockId.toUpperCase(),
        start_date: startDate,
    });
    cacheSet(key, data);
    return data;
}
exports.fetchUSStockPrice = fetchUSStockPrice;
async function fetchTaiwanStockInfo(stockId) {
    const key = `info|${stockId || 'all'}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const params = {};
    if (stockId)
        params.data_id = stockId;
    const data = await fetchDataset('TaiwanStockInfo', params);
    cacheSet(key, data);
    return data;
}
exports.fetchTaiwanStockInfo = fetchTaiwanStockInfo;
const FINANCIAL_KEYS = [
    'EPS',
    'Revenue',
    'GrossProfit',
    'OperatingIncome',
    'IncomeAfterTaxes',
    'TotalAssets',
    'TotalEquity',
];
async function getTaiwanStockSummary(stockId) {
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
        const yearAgo = revenue.find((x) => x.revenue_year === r.revenue_year - 1 && x.revenue_month === r.revenue_month);
        const yoy = yearAgo && yearAgo.revenue > 0 ? ((r.revenue - yearAgo.revenue) / yearAgo.revenue) * 100 : null;
        return { date: r.date, revenue: r.revenue, revenue_yoy: yoy };
    });
    // 把 financial statements 整理成「期別 → 項目 → 值」
    const byDate = new Map();
    for (const row of financials) {
        if (!FINANCIAL_KEYS.includes(row.type))
            continue;
        if (!byDate.has(row.date))
            byDate.set(row.date, {});
        byDate.get(row.date)[row.type] = row.value;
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
exports.getTaiwanStockSummary = getTaiwanStockSummary;

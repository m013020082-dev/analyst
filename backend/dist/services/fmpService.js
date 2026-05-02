"use strict";
/**
 * Financial Modeling Prep (FMP) 美股資料服務
 *
 * 補完美股 fundamentals — 與 FinMind 台股摘要對稱。
 * Doc：https://financialmodelingprep.com/developer/docs/stable
 *
 * Token：環境變數 FMP_API_KEY
 * Free tier：250 calls/day，annual ratios/key-metrics + quarterly income-statement
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.fmpProfile = fmpProfile;
exports.fmpPriceTargetConsensus = fmpPriceTargetConsensus;
exports.fmpQuote = fmpQuote;
exports.fmpIncomeStatementsQuarterly = fmpIncomeStatementsQuarterly;
exports.fmpKeyMetricsAnnual = fmpKeyMetricsAnnual;
exports.fmpHistoricalPrice = fmpHistoricalPrice;
exports.fmpRatiosAnnual = fmpRatiosAnnual;
exports.getUSStockSummary = getUSStockSummary;
const BASE = 'https://financialmodelingprep.com/stable';
function getKey() {
    const k = process.env.FMP_API_KEY || '';
    if (!k)
        throw new Error('FMP_API_KEY 未設定');
    return k;
}
async function fmpFetch(path, params = {}) {
    const usp = new URLSearchParams({ ...params, apikey: getKey() });
    const url = `${BASE}/${path}?${usp.toString()}`;
    const res = await fetch(url);
    if (!res.ok)
        throw new Error(`FMP ${path} HTTP ${res.status}`);
    const json = (await res.json());
    if (json && typeof json === 'object' && 'Error Message' in json) {
        throw new Error(`FMP ${path}: ${json['Error Message']}`);
    }
    return json;
}
// 5min in-memory cache
const CACHE = new Map();
const TTL = 5 * 60 * 1000;
function cacheGet(k) {
    const h = CACHE.get(k);
    if (!h || Date.now() > h.expiry) {
        if (h)
            CACHE.delete(k);
        return null;
    }
    return h.data;
}
function cacheSet(k, d) {
    if (CACHE.size >= 200) {
        const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 100);
        for (const [key] of oldest)
            CACHE.delete(key);
    }
    CACHE.set(k, { data: d, expiry: Date.now() + TTL });
}
async function fmpProfile(symbol) {
    const key = `profile|${symbol}`;
    const hit = cacheGet(key);
    if (hit !== null)
        return hit;
    const arr = await fmpFetch('profile', { symbol });
    const p = Array.isArray(arr) && arr[0] ? arr[0] : null;
    cacheSet(key, p);
    return p;
}
async function fmpPriceTargetConsensus(symbol) {
    const key = `pt-consensus|${symbol}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    try {
        const arr = await fmpFetch('price-target-consensus', { symbol });
        const r = Array.isArray(arr) && arr[0] ? arr[0] : null;
        if (r)
            cacheSet(key, r); // 只 cache 成功 response，避免 transient empty 卡住
        return r;
    }
    catch {
        return null;
    }
}
async function fmpQuote(symbol) {
    const key = `quote|${symbol}`;
    const hit = cacheGet(key);
    if (hit !== null)
        return hit;
    const arr = await fmpFetch('quote', { symbol });
    const q = Array.isArray(arr) && arr[0] ? arr[0] : null;
    cacheSet(key, q);
    return q;
}
async function fmpIncomeStatementsQuarterly(symbol, limit = 5) {
    // Free tier: limit max 5
    const cappedLimit = Math.min(limit, 5);
    const key = `income|${symbol}|${cappedLimit}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const arr = await fmpFetch('income-statement', {
        symbol,
        period: 'quarter',
        limit: String(cappedLimit),
    });
    cacheSet(key, arr);
    return arr;
}
async function fmpKeyMetricsAnnual(symbol, limit = 3) {
    const key = `metrics|${symbol}|${limit}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const arr = await fmpFetch('key-metrics', {
        symbol,
        period: 'annual',
        limit: String(limit),
    });
    cacheSet(key, arr);
    return arr;
}
async function fmpHistoricalPrice(symbol) {
    const key = `hist|${symbol}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const arr = await fmpFetch('historical-price-eod/light', { symbol });
    cacheSet(key, arr);
    return arr;
}
async function fmpRatiosAnnual(symbol, limit = 3) {
    const key = `ratios|${symbol}|${limit}`;
    const hit = cacheGet(key);
    if (hit)
        return hit;
    const arr = await fmpFetch('ratios', {
        symbol,
        period: 'annual',
        limit: String(limit),
    });
    cacheSet(key, arr);
    return arr;
}
async function getUSStockSummary(symbol) {
    const sym = symbol.toUpperCase();
    const [profile, quote, income, metrics, ratios] = await Promise.all([
        fmpProfile(sym).catch(() => null),
        fmpQuote(sym).catch(() => null),
        fmpIncomeStatementsQuarterly(sym, 5).catch(() => []),
        fmpKeyMetricsAnnual(sym, 3).catch(() => []),
        fmpRatiosAnnual(sym, 3).catch(() => []),
    ]);
    // Merge metrics + ratios by fiscalYear
    const byYear = new Map();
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

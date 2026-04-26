"use strict";
/**
 * 加密幣資料：直接打 Binance public REST API（無需金鑰）
 *
 * Doc: https://developers.binance.com/docs/binance-spot-api-docs/rest-api
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchBinanceKlines = exports.isCryptoTicker = exports.normalizeBinanceSymbol = void 0;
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
    if (CACHE.size >= 100) {
        const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 50);
        for (const [key] of oldest)
            CACHE.delete(key);
    }
    CACHE.set(k, { data: d, expiry: Date.now() + TTL });
}
/**
 * 標準化 ticker 為 Binance symbol。
 * 接受：BTC、BTC-USD、BTC/USDT、BTCUSDT
 * 全部標準化為 BTCUSDT。
 */
function normalizeBinanceSymbol(input) {
    let s = input.toUpperCase().replace(/[\/\-]/g, '');
    if (/^[A-Z]+USDT?$/.test(s)) {
        if (s.endsWith('USD') && !s.endsWith('USDT'))
            s = s.slice(0, -3) + 'USDT';
        return s;
    }
    // 純幣名（BTC、ETH 等）→ 預設加 USDT
    if (/^[A-Z]{2,6}$/.test(s))
        return `${s}USDT`;
    return null;
}
exports.normalizeBinanceSymbol = normalizeBinanceSymbol;
function isCryptoTicker(input) {
    return normalizeBinanceSymbol(input) !== null && /^[A-Z\/\-]+$/i.test(input);
}
exports.isCryptoTicker = isCryptoTicker;
async function fetchBinanceKlines(symbol, days = 365) {
    const cacheKey = `${symbol}|${days}`;
    const hit = cacheGet(cacheKey);
    if (hit)
        return hit;
    // Binance limit max 1000，days <= 1000 我們安全
    const limit = Math.min(days, 1000);
    const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1d&limit=${limit}`;
    const res = await fetch(url);
    if (!res.ok)
        throw new Error(`Binance ${symbol} HTTP ${res.status}`);
    const raw = (await res.json());
    if (!Array.isArray(raw))
        throw new Error('Binance unexpected response');
    const candles = raw.map((row) => {
        const r = row;
        const date = new Date(r[0]).toISOString().slice(0, 10);
        return {
            date,
            close: Number(r[4]),
            high: Number(r[2]),
            low: Number(r[3]),
            volume: Number(r[5]),
        };
    });
    cacheSet(cacheKey, candles);
    return candles;
}
exports.fetchBinanceKlines = fetchBinanceKlines;

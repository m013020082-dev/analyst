"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const stockAnalyzerService_1 = require("../services/stockAnalyzerService");
const technicalIndicatorService_1 = require("../services/technicalIndicatorService");
const finmindService_1 = require("../services/finmindService");
const fmpService_1 = require("../services/fmpService");
const yahooFinanceService_1 = require("../services/yahooFinanceService");
const googleNewsService_1 = require("../services/googleNewsService");
const cnyesNewsService_1 = require("../services/cnyesNewsService");
const youtubeService_1 = require("../services/youtubeService");
const youtubeTranscriptService_1 = require("../services/youtubeTranscriptService");
const analystInsightsService_1 = require("../services/analystInsightsService");
const pttSentimentService_1 = require("../services/pttSentimentService");
const threadsStockScraper_1 = require("../services/threadsStockScraper");
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const twStockFutures_1 = require("../data/twStockFutures");
const strategyService_1 = require("../services/strategyService");
const macroService_1 = require("../services/macroService");
const eventService_1 = require("../services/eventService");
const cryptoService_1 = require("../services/cryptoService");
const router = (0, express_1.Router)();
// GET /api/stocks/system-health
// 檢查所有資料源是否可用
router.get('/system-health', async (_req, res) => {
    const checks = [];
    const probe = async (name, fn) => {
        const start = Date.now();
        try {
            await fn();
            checks.push({ name, ok: true, ms: Date.now() - start });
        }
        catch (e) {
            checks.push({ name, ok: false, ms: Date.now() - start, note: e instanceof Error ? e.message.slice(0, 80) : 'err' });
        }
    };
    await Promise.all([
        probe('FinMind (TW prices)', async () => {
            const { fetchTaiwanStockPrice } = await Promise.resolve().then(() => __importStar(require('../services/finmindService')));
            await fetchTaiwanStockPrice('2330', 5);
        }),
        probe('FMP (US fundamentals)', async () => {
            const { fmpQuote } = await Promise.resolve().then(() => __importStar(require('../services/fmpService')));
            await fmpQuote('AAPL');
        }),
        probe('Yahoo Finance (analyst targets)', async () => {
            const { getAnalystTarget } = await Promise.resolve().then(() => __importStar(require('../services/yahooFinanceService')));
            await getAnalystTarget('AAPL');
        }),
        probe('Google News RSS', async () => {
            const { searchGoogleNews } = await Promise.resolve().then(() => __importStar(require('../services/googleNewsService')));
            await searchGoogleNews('台股', { limit: 3 });
        }),
        probe('Cnyes News', async () => {
            const { searchCnyesNews } = await Promise.resolve().then(() => __importStar(require('../services/cnyesNewsService')));
            await searchCnyesNews('台積電', 3);
        }),
        probe('YouTube Data API', async () => {
            const { searchYoutube } = await Promise.resolve().then(() => __importStar(require('../services/youtubeService')));
            await searchYoutube('台股', { maxResults: 1 });
        }),
        probe('PTT 股票板', async () => {
            const r = await fetch('https://www.ptt.cc/bbs/Stock/index.html', {
                headers: { 'User-Agent': 'Mozilla/5.0', Cookie: 'over18=1' },
                signal: AbortSignal.timeout(8000),
            });
            if (!r.ok)
                throw new Error(`HTTP ${r.status}`);
        }),
        probe('MiniMax (AI)', async () => {
            if (!process.env.MINIMAX_API_KEY)
                throw new Error('未設定 MINIMAX_API_KEY');
        }),
        probe('Groq Whisper (key)', async () => {
            if (!process.env.GROQ_API_KEY)
                throw new Error('未設定 GROQ_API_KEY');
        }),
        probe('Threads cookies', async () => {
            if (!process.env.THREADS_SESSIONID)
                throw new Error('未設定 THREADS_SESSIONID');
        }),
    ]);
    const okCount = checks.filter((c) => c.ok).length;
    res.json({
        success: true,
        status: okCount === checks.length ? 'healthy' : okCount >= checks.length - 2 ? 'degraded' : 'unhealthy',
        healthy: okCount,
        total: checks.length,
        checks,
        generatedAt: new Date().toISOString(),
    });
});
// GET /api/stocks/disclaimer
router.get('/disclaimer', (_req, res) => {
    res.json({ disclaimer: stockAnalyzerService_1.STOCK_DISCLAIMER });
});
// POST /api/stocks/industry-analysis
router.post('/industry-analysis', async (req, res) => {
    try {
        const { industry, region, horizon_years } = req.body || {};
        if (!industry || typeof industry !== 'string') {
            return res.status(400).json({ error: 'industry 為必填欄位（字串）' });
        }
        const result = await (0, stockAnalyzerService_1.analyzeIndustry)({
            industry,
            region: typeof region === 'string' ? region : undefined,
            horizon_years: typeof horizon_years === 'number' && horizon_years > 0 && horizon_years <= 10
                ? horizon_years
                : undefined,
        });
        res.json({ success: true, result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] industry-analysis error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/screen
router.post('/screen', async (req, res) => {
    try {
        const { industry, region, market_cap, growth_profile, notes } = req.body || {};
        const result = await (0, stockAnalyzerService_1.buildScreenerFramework)({
            industry: typeof industry === 'string' ? industry : undefined,
            region: typeof region === 'string' ? region : undefined,
            market_cap: market_cap === 'small' || market_cap === 'mid' || market_cap === 'large' || market_cap === 'any'
                ? market_cap
                : undefined,
            growth_profile: growth_profile === 'high_growth' ||
                growth_profile === 'stable' ||
                growth_profile === 'turnaround' ||
                growth_profile === 'any'
                ? growth_profile
                : undefined,
            notes: typeof notes === 'string' ? notes : undefined,
        });
        res.json({ success: true, result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] screen error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/opinion
router.post('/opinion', async (req, res) => {
    try {
        const { company, ticker, region } = req.body || {};
        if (!company || typeof company !== 'string') {
            return res.status(400).json({ error: 'company 為必填欄位（字串）' });
        }
        const result = await (0, stockAnalyzerService_1.generateStockOpinion)({
            company,
            ticker: typeof ticker === 'string' ? ticker : undefined,
            region: typeof region === 'string' ? region : undefined,
        });
        res.json({ success: true, result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] opinion error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/peer-comparison
router.post('/peer-comparison', async (req, res) => {
    try {
        const { company, ticker, region } = req.body || {};
        if (!company || typeof company !== 'string') {
            return res.status(400).json({ error: 'company 為必填欄位（字串）' });
        }
        const result = await (0, stockAnalyzerService_1.comparePeers)({
            company,
            ticker: typeof ticker === 'string' ? ticker : undefined,
            region: typeof region === 'string' ? region : undefined,
        });
        res.json({ success: true, result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] peer-comparison error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/backtest-plan
router.post('/backtest-plan', async (req, res) => {
    try {
        const { strategy, market, period } = req.body || {};
        if (!strategy || typeof strategy !== 'string') {
            return res.status(400).json({ error: 'strategy 為必填欄位（字串）' });
        }
        const result = await (0, stockAnalyzerService_1.generateBacktestPlan)({
            strategy,
            market: typeof market === 'string' ? market : undefined,
            period: typeof period === 'string' ? period : undefined,
        });
        res.json({ success: true, result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] backtest-plan error:', message);
        res.status(500).json({ error: message });
    }
});
const PRICE_CACHE = new Map();
const PRICE_TTL_MS = 5 * 60 * 1000;
const PRICE_CACHE_MAX = 200;
function priceCacheGet(key) {
    const hit = PRICE_CACHE.get(key);
    if (!hit)
        return null;
    if (Date.now() > hit.expiry) {
        PRICE_CACHE.delete(key);
        return null;
    }
    return hit;
}
function priceCacheSet(key, payload) {
    if (PRICE_CACHE.size >= PRICE_CACHE_MAX) {
        // Evict oldest half (by insertedAt)
        const sorted = [...PRICE_CACHE.entries()].sort((a, b) => a[1].insertedAt - b[1].insertedAt);
        const dropCount = Math.floor(PRICE_CACHE_MAX / 2);
        for (let i = 0; i < dropCount && i < sorted.length; i++) {
            PRICE_CACHE.delete(sorted[i][0]);
        }
    }
    const now = Date.now();
    PRICE_CACHE.set(key, { payload, expiry: now + PRICE_TTL_MS, insertedAt: now });
}
router.get('/fetch-prices', async (req, res) => {
    try {
        const tickerRaw = String(req.query.ticker || '').trim();
        const days = Math.max(30, Math.min(2000, Number(req.query.days) || 365));
        if (!tickerRaw) {
            return res.status(400).json({ error: 'ticker 為必填欄位' });
        }
        // 自動推斷市場代碼
        const lower = tickerRaw.toLowerCase();
        let symbol = lower;
        if (!lower.includes('.')) {
            if (/^\d{4,6}$/.test(lower))
                symbol = `${lower}.tw`;
            else
                symbol = `${lower}.us`;
        }
        const cacheKey = `${symbol}|${days}`;
        const cached = priceCacheGet(cacheKey);
        if (cached) {
            res.setHeader('X-Cache', 'HIT');
            const ttlSec = Math.max(0, Math.floor((cached.expiry - Date.now()) / 1000));
            res.setHeader('Cache-Control', `private, max-age=${ttlSec}`);
            console.log(`[stocks] fetch-prices cache HIT: ${cacheKey} (ttl=${ttlSec}s)`);
            return res.json({ success: true, ...cached.payload });
        }
        res.setHeader('X-Cache', 'MISS');
        // Crypto routing: BTC、BTCUSDT、BTC-USD、BTC/USDT
        if ((0, cryptoService_1.isCryptoTicker)(tickerRaw)) {
            const binSym = (0, cryptoService_1.normalizeBinanceSymbol)(tickerRaw);
            if (binSym) {
                try {
                    const candles = await (0, cryptoService_1.fetchBinanceKlines)(binSym, days);
                    if (candles.length >= 30) {
                        const csv = ['date,close,volume', ...candles.map((c) => `${c.date},${c.close},${c.volume}`)].join('\n');
                        const payload = { ticker: tickerRaw, symbol: binSym, count: candles.length, csv };
                        priceCacheSet(cacheKey, payload);
                        res.setHeader('X-Source', 'binance');
                        return res.json({ success: true, ...payload });
                    }
                }
                catch (e) {
                    return res.status(404).json({ error: `Binance 抓取失敗：${e instanceof Error ? e.message : ''}` });
                }
            }
        }
        // Smart routing: TW → FinMind, US → FMP. Stooq 作為 fallback。
        const isTW = /^\d{4,6}\.tw$/i.test(symbol);
        const isUS = /^[a-z\.\-]+\.us$/i.test(symbol);
        if (isTW) {
            try {
                const stockId = symbol.replace(/\.tw$/i, '');
                const rows = await (0, finmindService_1.fetchTaiwanStockPrice)(stockId, days);
                if (rows.length >= 30) {
                    const csv = ['date,close,volume', ...rows.map((r) => `${r.date},${r.close},${r.Trading_Volume}`)].join('\n');
                    const payload = { ticker: tickerRaw, symbol, count: rows.length, csv };
                    priceCacheSet(cacheKey, payload);
                    res.setHeader('X-Source', 'finmind');
                    return res.json({ success: true, ...payload });
                }
            }
            catch (e) {
                console.warn('[stocks] finmind price fallback to stooq:', e instanceof Error ? e.message : e);
            }
        }
        else if (isUS) {
            try {
                const sym = symbol.replace(/\.us$/i, '').toUpperCase();
                const rows = await (0, fmpService_1.fmpHistoricalPrice)(sym);
                // FMP 回傳由新到舊；過濾 days 天內並轉為由舊到新
                const cutoff = Date.now() - days * 86400000;
                const filtered = rows
                    .filter((r) => new Date(r.date).getTime() >= cutoff)
                    .sort((a, b) => (a.date < b.date ? -1 : 1));
                if (filtered.length >= 30) {
                    const csv = ['date,close,volume', ...filtered.map((r) => `${r.date},${r.price},${r.volume}`)].join('\n');
                    const payload = { ticker: tickerRaw, symbol, count: filtered.length, csv };
                    priceCacheSet(cacheKey, payload);
                    res.setHeader('X-Source', 'fmp');
                    return res.json({ success: true, ...payload });
                }
            }
            catch (e) {
                console.warn('[stocks] fmp price fallback to stooq:', e instanceof Error ? e.message : e);
            }
        }
        res.setHeader('X-Source', 'stooq');
        const end = new Date();
        const start = new Date(end.getTime() - days * 86400000);
        const fmt = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(symbol)}&i=d&d1=${fmt(start)}&d2=${fmt(end)}`;
        const upstream = await fetch(url);
        if (!upstream.ok) {
            return res
                .status(502)
                .json({ error: `Stooq 回應錯誤 (${upstream.status})，請確認 ticker 格式（例：aapl.us、2330.tw）` });
        }
        const raw = await upstream.text();
        const trimmed = raw.trim();
        if (!trimmed || /^no data/i.test(trimmed) || trimmed.toLowerCase().includes('<html')) {
            return res
                .status(404)
                .json({ error: `找不到 ${symbol} 的歷史資料，請確認代碼或市場後綴（.us/.tw/.hk/...）` });
        }
        const lines = trimmed.split(/\r?\n/);
        const header = (lines[0] || '').toLowerCase();
        if (!header.includes('date') || !header.includes('close')) {
            return res.status(502).json({ error: 'Stooq 回應格式異常，請稍後再試' });
        }
        const cols = header.split(',');
        const dateIdx = cols.indexOf('date');
        const closeIdx = cols.indexOf('close');
        const volumeIdx = cols.indexOf('volume');
        if (dateIdx < 0 || closeIdx < 0) {
            return res.status(502).json({ error: 'Stooq 欄位缺漏' });
        }
        const hasVolume = volumeIdx >= 0;
        const out = [hasVolume ? 'date,close,volume' : 'date,close'];
        for (let i = 1; i < lines.length; i++) {
            const parts = lines[i].split(',');
            if (parts.length <= Math.max(dateIdx, closeIdx))
                continue;
            const date = parts[dateIdx];
            const close = parts[closeIdx];
            if (!date || !close || close === 'N/D')
                continue;
            if (hasVolume) {
                const vol = (parts[volumeIdx] || '').trim();
                out.push(`${date},${close},${vol && vol !== 'N/D' ? vol : ''}`);
            }
            else {
                out.push(`${date},${close}`);
            }
        }
        if (out.length < 31) {
            return res
                .status(404)
                .json({ error: `${symbol} 取得的資料筆數過少（${out.length - 1} 筆），無法計算技術指標` });
        }
        const payload = {
            ticker: tickerRaw,
            symbol,
            count: out.length - 1,
            csv: out.join('\n'),
        };
        priceCacheSet(cacheKey, payload);
        res.json({ success: true, ...payload });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] fetch-prices error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/finmind/summary?ticker=2330
// 抓 FinMind 真實資料（基本資料 + 最新股價 + 月營收 + 季度財報）
router.get('/finmind/summary', async (req, res) => {
    try {
        const ticker = String(req.query.ticker || '').trim();
        if (!ticker)
            return res.status(400).json({ error: 'ticker 為必填' });
        // 接受純數字或 4-6 碼
        const stockId = ticker.replace(/\.tw$/i, '');
        if (!/^\d{4,6}$/.test(stockId)) {
            return res.status(400).json({ error: 'FinMind summary 目前僅支援台股 4-6 位數字代碼（例：2330）' });
        }
        const summary = await (0, finmindService_1.getTaiwanStockSummary)(stockId);
        res.json({ success: true, summary });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] finmind/summary error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/fmp/summary?ticker=AAPL
// 抓 FMP 美股 fundamentals（profile + quote + income + metrics + ratios）
router.get('/fmp/summary', async (req, res) => {
    try {
        const ticker = String(req.query.ticker || '').trim();
        if (!ticker)
            return res.status(400).json({ error: 'ticker 為必填' });
        const symbol = ticker.replace(/\.us$/i, '').toUpperCase();
        if (!/^[A-Z\.\-]{1,8}$/.test(symbol)) {
            return res.status(400).json({ error: 'FMP summary 僅支援美股 ticker（字母 1-8 碼）' });
        }
        const summary = await (0, fmpService_1.getUSStockSummary)(symbol);
        res.json({ success: true, summary });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] fmp/summary error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/finmind/price?ticker=2330&days=365
// 台股或美股 K 線（依代碼自動判斷）
router.get('/finmind/price', async (req, res) => {
    try {
        const ticker = String(req.query.ticker || '').trim();
        const days = Math.max(30, Math.min(2000, Number(req.query.days) || 365));
        if (!ticker)
            return res.status(400).json({ error: 'ticker 為必填' });
        const lower = ticker.toLowerCase().replace(/\.(tw|us)$/i, '');
        const isTW = /^\d{4,6}$/.test(lower);
        if (isTW) {
            const rows = await (0, finmindService_1.fetchTaiwanStockPrice)(lower, days);
            const csv = ['date,close,volume', ...rows.map((r) => `${r.date},${r.close},${r.Trading_Volume}`)].join('\n');
            return res.json({ success: true, ticker, market: 'tw', count: rows.length, csv });
        }
        else {
            const rows = await (0, finmindService_1.fetchUSStockPrice)(lower, days);
            const csv = ['date,close,volume', ...rows.map((r) => `${r.date},${r.Close},${r.Volume}`)].join('\n');
            return res.json({ success: true, ticker, market: 'us', count: rows.length, csv });
        }
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] finmind/price error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/upcoming-events
router.post('/upcoming-events', async (req, res) => {
    try {
        const { tickers, horizon_days } = req.body || {};
        if (!Array.isArray(tickers)) {
            return res.status(400).json({ error: 'tickers 為必填（陣列）' });
        }
        const horizon = typeof horizon_days === 'number' && horizon_days > 0 && horizon_days <= 60 ? horizon_days : 14;
        const events = await (0, eventService_1.getUpcomingEvents)(tickers.map((t) => String(t || '').trim()).filter(Boolean), horizon);
        res.json({ success: true, horizon_days: horizon, count: events.length, events });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] upcoming-events error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/sector-heatmap
router.get('/sector-heatmap', async (_req, res) => {
    try {
        const sectors = await (0, eventService_1.getSectorHeatmap)();
        res.json({ success: true, sectors });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] sector-heatmap error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/quick-backtest
router.post('/quick-backtest', async (req, res) => {
    try {
        const { ticker, strategy, fast, slow, rsi_period, rsi_buy, rsi_sell, days } = req.body || {};
        if (!ticker || typeof ticker !== 'string') {
            return res.status(400).json({ error: 'ticker 為必填' });
        }
        if (strategy !== 'sma_cross' && strategy !== 'rsi_reversion') {
            return res.status(400).json({ error: 'strategy 必須是 sma_cross 或 rsi_reversion' });
        }
        const result = await (0, eventService_1.runQuickBacktest)({
            ticker: ticker.trim(),
            strategy,
            fast: typeof fast === 'number' ? fast : undefined,
            slow: typeof slow === 'number' ? slow : undefined,
            rsi_period: typeof rsi_period === 'number' ? rsi_period : undefined,
            rsi_buy: typeof rsi_buy === 'number' ? rsi_buy : undefined,
            rsi_sell: typeof rsi_sell === 'number' ? rsi_sell : undefined,
            days: typeof days === 'number' ? days : undefined,
        });
        res.json({ success: true, result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] quick-backtest error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/macro
// 大盤擇時：VIX、殖利率曲線、台股加權
router.get('/macro', async (_req, res) => {
    try {
        const snapshot = await (0, macroService_1.getMacroSnapshot)();
        res.json({ success: true, snapshot });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] macro error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/universes
// 取得預設 universe 清單
router.get('/universes', (_req, res) => {
    const list = Object.entries(strategyService_1.TW_UNIVERSES).map(([key, v]) => ({
        key,
        label: v.label,
        count: v.tickers.length,
    }));
    res.json({ success: true, universes: list });
});
// GET /api/stocks/universe-tickers?key=tw_all
// 取得指定 universe 的 ticker 清單（前端載入按鈕用）
router.get('/universe-tickers', (req, res) => {
    const key = String(req.query.key || '');
    const u = strategyService_1.TW_UNIVERSES[key];
    if (!u)
        return res.status(404).json({ error: `universe '${key}' 不存在` });
    res.json({ success: true, key, label: u.label, tickers: u.tickers });
});
// POST /api/stocks/discover
// 潛力股雷達：給 universe + 篩選條件，掃出符合的潛力股
router.post('/discover', async (req, res) => {
    try {
        const { universe, custom_tickers, mode, min_yoy, min_streak, min_price_3m, min_price_6m } = req.body || {};
        // 決定要掃的 ticker 列表
        let tickers = [];
        if (typeof universe === 'string' && strategyService_1.TW_UNIVERSES[universe]) {
            tickers = strategyService_1.TW_UNIVERSES[universe].tickers;
        }
        else if (Array.isArray(custom_tickers)) {
            tickers = custom_tickers.map((t) => String(t || '').trim()).filter(Boolean);
        }
        else {
            return res.status(400).json({ error: 'universe 或 custom_tickers 必須擇一提供' });
        }
        if (tickers.length === 0) {
            return res.status(400).json({ error: '沒有可掃描的 ticker' });
        }
        if (tickers.length > 300) {
            return res.status(400).json({ error: '一次最多掃 300 檔（避免 quota 爆掉）' });
        }
        const validModes = ['revenue_growth', 'price_momentum', 'dual', 'mean_reversion'];
        const m = validModes.includes(mode) ? mode : 'dual';
        const rows = await (0, strategyService_1.discoverPotentialStocks)({
            tickers,
            mode: m,
            min_yoy: typeof min_yoy === 'number' ? min_yoy : undefined,
            min_streak: typeof min_streak === 'number' ? min_streak : undefined,
            min_price_3m: typeof min_price_3m === 'number' ? min_price_3m : undefined,
            min_price_6m: typeof min_price_6m === 'number' ? min_price_6m : undefined,
        });
        res.json({
            success: true,
            universe: universe || 'custom',
            mode: m,
            total: rows.length,
            passing: rows.filter((r) => r.passes).length,
            rows,
        });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] discover error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/target-gap
// 目標價缺口：分析師共識目標價 vs 現價缺口最大的股票
// 資料源：Yahoo Finance（免費、免 API key、台股 + 美股皆可）
router.post('/target-gap', async (req, res) => {
    try {
        const { tickers } = req.body || {};
        if (!Array.isArray(tickers) || tickers.length === 0) {
            return res.status(400).json({ error: 'tickers 為必填（陣列）' });
        }
        if (tickers.length > 100) {
            return res.status(400).json({ error: '一次最多 100 檔（避免 quota 爆掉）' });
        }
        const cleaned = tickers.map((t) => String(t || '').trim()).filter(Boolean);
        // Yahoo Finance 容忍高並行；100 檔走一次 Promise.all
        const allResults = await Promise.all(cleaned.map(async (ticker) => {
            const isTW = /^\d{4,6}$/.test(ticker.replace(/\.tw$/i, '').replace(/\.two$/i, ''));
            const cleanTicker = ticker.replace(/\.tw$/i, '').replace(/\.two$/i, '').replace(/\.us$/i, '');
            const ret = {
                ticker: cleanTicker,
                name: isTW ? TW_NAME_LOOKUP.get(cleanTicker) || null : null,
                symbol: null,
                market: isTW ? 'tw' : 'us',
                current_price: null,
                target_low: null,
                target_mean: null,
                target_high: null,
                target_median: null,
                analyst_count: null,
                gap_pct: null,
                has_data: false,
            };
            try {
                const data = await (0, yahooFinanceService_1.getAnalystTarget)(ticker);
                if (!data)
                    return ret;
                ret.symbol = data.symbol;
                ret.current_price = data.current_price;
                ret.target_low = data.target_low;
                ret.target_mean = data.target_mean;
                ret.target_high = data.target_high;
                ret.target_median = data.target_median;
                ret.analyst_count = data.analyst_count;
                if (data.current_price && data.target_mean) {
                    ret.gap_pct = ((data.target_mean - data.current_price) / data.current_price) * 100;
                    ret.has_data = true;
                }
                return ret;
            }
            catch {
                return ret;
            }
        }));
        const results = allResults;
        // 依 gap_pct 由大到小（缺口大 = 目標價遠高於現價，分析師看好）
        results.sort((a, b) => (b.gap_pct ?? -9999) - (a.gap_pct ?? -9999));
        res.json({
            success: true,
            count: results.length,
            with_data: results.filter((r) => r.has_data).length,
            rows: results,
        });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] target-gap error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/news?ticker=2330&topic=target-price
// 個股新聞 — 透過 Google News RSS（中文 / 台灣地區優先）
// topic：'target-price' 補上「目標價」/ 'general' 一般新聞
const TW_NAME_LOOKUP = new Map(twStockFutures_1.TW_STOCK_FUTURES.map((s) => [s.id, s.name]));
router.get('/news', async (req, res) => {
    try {
        const ticker = String(req.query.ticker || '').trim();
        const topic = String(req.query.topic || 'target-price');
        const limit = Math.min(30, Math.max(5, Number(req.query.limit) || 15));
        if (!ticker)
            return res.status(400).json({ error: 'ticker 為必填' });
        const cleanTicker = ticker.replace(/\.tw$/i, '').replace(/\.two$/i, '').replace(/\.us$/i, '');
        const isTW = /^\d{4,6}$/.test(cleanTicker);
        // 組查詢字串
        let query;
        let lang;
        let country;
        if (isTW) {
            const name = TW_NAME_LOOKUP.get(cleanTicker);
            const subject = name ? `${name} ${cleanTicker}` : cleanTicker;
            query = topic === 'target-price' ? `${subject} 目標價` : subject;
            lang = 'zh-TW';
            country = 'TW';
        }
        else {
            const sym = cleanTicker.toUpperCase();
            query = topic === 'target-price' ? `${sym} stock target price analyst` : `${sym} stock`;
            lang = 'en-US';
            country = 'US';
        }
        // 平行打兩個來源（TW 才打鉅亨；US 只 Google）
        const sources = isTW
            ? [(0, googleNewsService_1.searchGoogleNews)(query, { lang, country, limit }), (0, cnyesNewsService_1.searchCnyesNews)(query, limit * 3)]
            : [(0, googleNewsService_1.searchGoogleNews)(query, { lang, country, limit })];
        const settled = await Promise.allSettled(sources);
        const rawItems = settled.flatMap((r, i) => {
            if (r.status !== 'fulfilled')
                return [];
            const items = r.value;
            // Cnyes 是 keyword OR-match，需手動過濾必須含公司名 / ticker
            if (i === 1 && isTW) {
                const name = TW_NAME_LOOKUP.get(cleanTicker);
                return items.filter((it) => (name && it.title.includes(name)) ||
                    it.title.includes(cleanTicker) ||
                    it.title.includes(`${cleanTicker}-TW`));
            }
            return items;
        });
        const allItems = rawItems.filter((it) => it.title);
        // dedup by normalized title — 留 CJK，移除空格 / 標點 / 全形空格
        const norm = (t) => t.replace(/[\s\u3000]/g, '').replace(/[，。！？：；、""''「」（）()\[\]【】《》<>—\-…·,.\!\?:;"'\[\]]/g, '').slice(0, 30);
        const seen = new Set();
        const unique = [];
        for (const it of allItems) {
            const k = norm(it.title);
            if (seen.has(k))
                continue;
            seen.add(k);
            unique.push(it);
        }
        // 依日期由新到舊
        unique.sort((a, b) => (b.published_at || '').localeCompare(a.published_at || ''));
        const final = unique.slice(0, limit);
        res.json({
            success: true,
            ticker: cleanTicker,
            query,
            count: final.length,
            sources: settled.map((r, i) => ({
                name: i === 0 ? 'google_news' : 'cnyes',
                ok: r.status === 'fulfilled',
                count: r.status === 'fulfilled' ? r.value.length : 0,
            })),
            items: final,
        });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] news error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/comprehensive
// 綜合評估：把所有訊號（分析師目標價 + 爆發力 + 動能 + 月營收 + RSI）合在一張表
// 算出 -100 ~ +100 綜合評分 + 🟢🟡🔴 結論
router.post('/comprehensive', async (req, res) => {
    try {
        const { tickers } = req.body || {};
        if (!Array.isArray(tickers) || tickers.length === 0) {
            return res.status(400).json({ error: 'tickers 為必填（陣列）' });
        }
        if (tickers.length > 300) {
            return res.status(400).json({ error: '一次最多 300 檔' });
        }
        const cleaned = tickers.map((t) => String(t || '').trim()).filter(Boolean);
        // 讀 Threads cache（避免 comprehensive 觸發長時間 Playwright 抓取）
        const readThreadsCache = async () => {
            try {
                const raw = await fs.readFile(path.join(process.cwd(), 'cache', 'threads_sentiment.json'), 'utf8');
                const j = JSON.parse(raw);
                return new Map(j.hotTickers.map((t) => [t.ticker, t]));
            }
            catch {
                return new Map();
            }
        };
        // 平行：discover + target-gap + 輿情快取
        const [discoverRows, targetData, pttSnap, analystSnap, threadsMap] = await Promise.all([
            (0, strategyService_1.discoverPotentialStocks)({
                tickers: cleaned,
                mode: 'dual',
                min_yoy: -1000,
                min_streak: 0,
                min_price_3m: -1000,
                min_price_6m: -1000,
            }),
            Promise.all(cleaned.map((t) => (0, yahooFinanceService_1.getAnalystTarget)(t).catch(() => null))),
            (0, pttSentimentService_1.fetchPttSentiment)(3, false).catch(() => null),
            (0, analystInsightsService_1.getCachedInsights)().catch(() => null),
            readThreadsCache(),
        ]);
        const pttMap = new Map((pttSnap?.hotTickers || []).map((t) => [t.ticker, t]));
        const analystMap = new Map((analystSnap?.top_picks || []).map((p) => [p.ticker, p]));
        const targetMap = new Map();
        for (let i = 0; i < cleaned.length; i++) {
            const data = targetData[i];
            if (data) {
                const cleanT = cleaned[i].replace(/\.tw$/i, '').replace(/\.two$/i, '').replace(/\.us$/i, '');
                targetMap.set(cleanT, data);
            }
        }
        const rows = discoverRows.map((d) => {
            const t = targetMap.get(d.ticker) || null;
            let target_mean_final = t?.target_mean ?? null;
            let gap_final = t?.current_price && t?.target_mean
                ? ((t.target_mean - t.current_price) / t.current_price) * 100
                : null;
            let target_estimated = false;
            let gap_estimated = false;
            // 沒 Yahoo 共識時，依優先序退而求其次：
            // 1) analyst-insights 從 YouTube 抽出的目標價共識
            // 2) 現價 × (1 + 爆發力%)
            const cur = d.latest_close ?? t?.current_price ?? null;
            if (target_mean_final === null) {
                const analystP_pre = analystMap.get(d.ticker);
                const ytTarget = analystP_pre?.target_consensus;
                if (typeof ytTarget === 'number' && ytTarget > 0) {
                    target_mean_final = ytTarget;
                    target_estimated = true;
                    if (cur && cur > 0) {
                        gap_final = ((ytTarget - cur) / cur) * 100;
                        gap_estimated = true;
                    }
                }
                else if (cur && cur > 0 && d.forecast?.expected_pct !== undefined) {
                    target_mean_final = Number((cur * (1 + d.forecast.expected_pct / 100)).toFixed(2));
                    target_estimated = true;
                    gap_final = d.forecast.expected_pct;
                    gap_estimated = true;
                }
            }
            const gap = gap_final;
            // ── 綜合評分（-100 ~ +100）──
            const reasons = [];
            let score = 0;
            let weightTotal = 0;
            // 1. 分析師缺口 (35% — 最重要；估值預估時降為 10%)
            if (gap !== null) {
                const clipped = Math.max(-50, Math.min(50, gap));
                const w = gap_estimated ? 0.10 : 0.35;
                score += clipped * 2 * w;
                weightTotal += w;
                if (!gap_estimated) {
                    if (gap > 30)
                        reasons.push(`分析師目標價高於現價 ${gap.toFixed(0)}%`);
                    else if (gap < -20)
                        reasons.push(`分析師目標價低於現價 ${Math.abs(gap).toFixed(0)}%（警示）`);
                }
            }
            // 2. 爆發力 (20%)
            if (d.forecast) {
                const f = d.forecast.expected_pct;
                const clipped = Math.max(-30, Math.min(30, f));
                const confMul = d.forecast.confidence === 'high' ? 1 : d.forecast.confidence === 'medium' ? 0.7 : 0.4;
                score += (clipped / 30) * 100 * 0.2 * confMul;
                weightTotal += 0.2 * confMul;
                if (f > 8)
                    reasons.push(`模型推估 1-3 月 +${f.toFixed(0)}%`);
                else if (f < -8)
                    reasons.push(`模型推估 1-3 月 ${f.toFixed(0)}%（已過熱）`);
            }
            // 3. 月營收動能 (20%)
            if (d.revenue_yoy_3m !== null) {
                const clipped = Math.max(-30, Math.min(60, d.revenue_yoy_3m));
                score += (clipped / 60) * 100 * 0.2;
                weightTotal += 0.2;
                if (d.revenue_yoy_3m > 25 && d.positive_yoy_streak >= 3)
                    reasons.push(`月營收連 ${d.positive_yoy_streak} 月成長 +${d.revenue_yoy_3m.toFixed(0)}%`);
                else if (d.revenue_yoy_3m < -10)
                    reasons.push(`月營收衰退 ${d.revenue_yoy_3m.toFixed(0)}%`);
            }
            // 4. 價格動能（過熱懲罰）(15%)
            if (d.return_3m !== null) {
                let signal = 0;
                if (d.return_3m > 80) {
                    signal = -((d.return_3m - 80) * 0.5); // 已大漲，扣分
                    reasons.push(`3M 已漲 ${d.return_3m.toFixed(0)}%（過熱）`);
                }
                else if (d.return_3m > 10) {
                    signal = Math.min(d.return_3m, 50);
                }
                else if (d.return_3m < -15) {
                    signal = d.return_3m * 0.5;
                }
                score += Math.max(-100, Math.min(100, signal)) * 0.15;
                weightTotal += 0.15;
            }
            // 5. RSI 健康度 (8%)
            if (d.rsi_14 !== null) {
                let rsiSignal = 0;
                if (d.rsi_14 < 30) {
                    rsiSignal = 50; // 超賣機會
                    reasons.push(`RSI ${d.rsi_14.toFixed(0)}（超賣）`);
                }
                else if (d.rsi_14 > 75) {
                    rsiSignal = -40; // 過熱
                    reasons.push(`RSI ${d.rsi_14.toFixed(0)}（過熱）`);
                }
                else if (d.rsi_14 >= 40 && d.rsi_14 <= 60) {
                    rsiSignal = 20;
                }
                score += rsiSignal * 0.08;
                weightTotal += 0.08;
            }
            // 6. 輿情訊號（PTT 推噓 5% + Threads 熱度 3% + YouTube 分析師熱度 4%）
            const ptt = pttMap.get(d.ticker);
            const threads = threadsMap.get(d.ticker);
            const analystP = analystMap.get(d.ticker);
            // PTT 推噓淨值（爆 100 / 大噓 -100）→ clip 到 [-80, 100]
            if (ptt && ptt.mentions > 0) {
                const sig = Math.max(-80, Math.min(100, ptt.pushSum));
                score += sig * 0.05;
                weightTotal += 0.05;
            }
            // Threads 提及次數 → log scale，5 次 ≈ 50 分
            if (threads && threads.mentions > 0) {
                const sig = Math.min(60, Math.log2(threads.mentions + 1) * 25);
                score += sig * 0.03;
                weightTotal += 0.03;
            }
            // YouTube 分析師加權討論度 → 強多訊號（被討論本身就是看好或追蹤）
            if (analystP && analystP.weighted_mentions > 0) {
                const sig = Math.min(60, analystP.weighted_mentions * 5);
                score += sig * 0.04;
                weightTotal += 0.04;
            }
            const composite = weightTotal > 0 ? score / weightTotal * 1.0 : 0;
            let verdict;
            if (weightTotal < 0.3)
                verdict = 'no_data';
            else if (composite >= 30)
                verdict = 'strong_buy';
            else if (composite >= 10)
                verdict = 'buy';
            else if (composite > -10)
                verdict = 'neutral';
            else if (composite > -30)
                verdict = 'sell';
            else
                verdict = 'strong_sell';
            if (ptt && ptt.mentions > 0)
                reasons.push(`PTT 提及 ${ptt.mentions} 次（推噓 ${ptt.pushSum >= 0 ? '+' : ''}${ptt.pushSum}）`);
            if (analystP && analystP.weighted_mentions > 0)
                reasons.push(`YouTube 分析師討論 ${analystP.raw_mentions} 次（加權 ${analystP.weighted_mentions.toFixed(1)}）`);
            if (threads && threads.mentions > 0)
                reasons.push(`Threads 提及 ${threads.mentions} 次`);
            return {
                ticker: d.ticker,
                name: d.name || null,
                industry: d.industry || null,
                market: d.market,
                current_price: d.latest_close,
                return_3m: d.return_3m,
                return_6m: d.return_6m,
                revenue_yoy_3m: d.revenue_yoy_3m,
                positive_yoy_streak: d.positive_yoy_streak,
                rsi_14: d.rsi_14,
                momentum_score: d.composite_score,
                forecast_pct: d.forecast?.expected_pct ?? null,
                forecast_confidence: d.forecast?.confidence ?? null,
                target_mean: target_mean_final,
                target_low: t?.target_low ?? null,
                target_high: t?.target_high ?? null,
                analyst_count: t?.analyst_count ?? null,
                gap_pct: gap_final,
                target_estimated,
                gap_estimated,
                composite: Number(composite.toFixed(1)),
                verdict,
                reasons,
                ptt_mentions: ptt?.mentions || 0,
                ptt_push_sum: ptt?.pushSum || 0,
                threads_mentions: threads?.mentions || 0,
                analyst_weighted: analystP?.weighted_mentions || 0,
                analyst_target_consensus: analystP?.target_consensus ?? null,
            };
        });
        rows.sort((a, b) => b.composite - a.composite);
        res.json({
            success: true,
            count: rows.length,
            strong_buy: rows.filter((r) => r.verdict === 'strong_buy').length,
            buy: rows.filter((r) => r.verdict === 'buy').length,
            neutral: rows.filter((r) => r.verdict === 'neutral').length,
            sell: rows.filter((r) => r.verdict === 'sell').length,
            strong_sell: rows.filter((r) => r.verdict === 'strong_sell').length,
            rows,
        });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] comprehensive error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/youtube?ticker=2330&limit=20&days=90
// 找熱門 YouTube 台股分析師影片（依 viewCount 排序）
router.get('/youtube', async (req, res) => {
    try {
        const ticker = String(req.query.ticker || '').trim();
        const limit = Math.min(50, Math.max(5, Number(req.query.limit) || 20));
        const days = Math.min(365, Math.max(7, Number(req.query.days) || 90));
        const cleanTicker = ticker.replace(/\.tw$/i, '').replace(/\.two$/i, '').replace(/\.us$/i, '');
        const isTW = /^\d{4,6}$/.test(cleanTicker);
        let query;
        if (ticker) {
            const name = isTW ? TW_NAME_LOOKUP.get(cleanTicker) : null;
            query = isTW ? `${name ? `${name} ` : ''}${cleanTicker} 目標價` : `${cleanTicker.toUpperCase()} stock target price`;
        }
        else {
            query = String(req.query.q || '台股 目標價');
        }
        const videos = await (0, youtubeService_1.searchYoutube)(query, { maxResults: limit, daysBack: days });
        res.json({ success: true, query, count: videos.length, videos });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] youtube error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/analyst-insights?refresh=0
// 分析師風向：top 30 影片 + AI 摘要 → 共識 + 推薦個股
router.get('/analyst-insights', async (req, res) => {
    try {
        const force = req.query.refresh === '1' || req.query.refresh === 'true';
        const data = await (0, analystInsightsService_1.getAnalystInsights)(force);
        res.json({ success: true, ...data });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] insights error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/threads-sentiment?refresh=0
router.get('/threads-sentiment', async (req, res) => {
    try {
        const force = req.query.refresh === '1' || req.query.refresh === 'true';
        const data = await (0, threadsStockScraper_1.fetchThreadsSentiment)(force);
        res.json({ success: true, ...data });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] threads error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/ptt-sentiment?pages=3&refresh=0
router.get('/ptt-sentiment', async (req, res) => {
    try {
        const pages = Math.min(10, Math.max(1, Number(req.query.pages) || 3));
        const force = req.query.refresh === '1' || req.query.refresh === 'true';
        const data = await (0, pttSentimentService_1.fetchPttSentiment)(pages, force);
        res.json({ success: true, ...data });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] ptt error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/analyst-insights/cached
// 只回 cache，不刷新（避免前端剛打開就跑 30s+）
router.get('/analyst-insights/cached', async (_req, res) => {
    try {
        const data = await (0, analystInsightsService_1.getCachedInsights)();
        res.json({ success: true, has_cache: !!data, data });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/youtube/transcript?videoId=XXX
// 抓 YouTube 字幕（透過 yt-dlp）+ 落檔 cache
router.get('/youtube/transcript', async (req, res) => {
    try {
        const videoId = String(req.query.videoId || '').trim();
        if (!videoId)
            return res.status(400).json({ error: 'videoId 為必填' });
        const r = await (0, youtubeTranscriptService_1.getTranscript)(videoId);
        if (!r)
            return res.status(400).json({ error: 'videoId 格式無效' });
        res.json({ success: true, ...r });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] transcript error:', message);
        res.status(500).json({ error: message });
    }
});
// GET /api/stocks/news-summary?ticker=2330&limit=15
// 新聞 + AI 摘要：抓 N 條目標價新聞 → AI 結構化萃取券商共識 + 催化劑 + 風險
router.get('/news-summary', async (req, res) => {
    try {
        const ticker = String(req.query.ticker || '').trim();
        const limit = Math.min(20, Math.max(5, Number(req.query.limit) || 12));
        if (!ticker)
            return res.status(400).json({ error: 'ticker 為必填' });
        const cleanTicker = ticker.replace(/\.tw$/i, '').replace(/\.two$/i, '').replace(/\.us$/i, '');
        const isTW = /^\d{4,6}$/.test(cleanTicker);
        const name = isTW ? TW_NAME_LOOKUP.get(cleanTicker) : undefined;
        // 平行：抓新聞（兩源） + 抓 Yahoo target（補上下文）
        const newsQuery = isTW
            ? `${name ? `${name} ` : ''}${cleanTicker} 目標價`
            : `${cleanTicker.toUpperCase()} stock target price analyst`;
        const newsLang = isTW ? 'zh-TW' : 'en-US';
        const newsCountry = isTW ? 'TW' : 'US';
        const [googleResult, cnyesResult, yahooResult] = await Promise.allSettled([
            (0, googleNewsService_1.searchGoogleNews)(newsQuery, { lang: newsLang, country: newsCountry, limit }),
            isTW ? (0, cnyesNewsService_1.searchCnyesNews)(newsQuery, limit * 3) : Promise.resolve([]),
            (0, yahooFinanceService_1.getAnalystTarget)(ticker),
        ]);
        const googleItems = googleResult.status === 'fulfilled' ? googleResult.value : [];
        let cnyesItems = cnyesResult.status === 'fulfilled' ? cnyesResult.value : [];
        if (isTW) {
            cnyesItems = cnyesItems.filter((it) => (name && it.title.includes(name)) || it.title.includes(cleanTicker));
        }
        // dedup
        const norm = (t) => t.replace(/[\s\u3000]/g, '').replace(/[，。！？：；、""''「」（）()\[\]【】《》<>—\-…·,.\!\?:;"'\[\]]/g, '').slice(0, 30);
        const seen = new Set();
        const articles = [];
        for (const it of [...googleItems, ...cnyesItems]) {
            const k = norm(it.title);
            if (seen.has(k) || !it.title)
                continue;
            seen.add(k);
            articles.push(it);
        }
        articles.sort((a, b) => (b.published_at || '').localeCompare(a.published_at || ''));
        const yahooData = yahooResult.status === 'fulfilled' ? yahooResult.value : null;
        if (articles.length === 0) {
            return res.json({
                success: true,
                ticker: cleanTicker,
                articles: [],
                summary: null,
                yahoo: yahooData,
            });
        }
        const summary = await (0, stockAnalyzerService_1.summarizeNews)({
            ticker: cleanTicker,
            name,
            current_price: yahooData?.current_price ?? null,
            yahoo_target_mean: yahooData?.target_mean ?? null,
            articles: articles.slice(0, limit),
        });
        res.json({
            success: true,
            ticker: cleanTicker,
            name: name || null,
            articles: articles.slice(0, limit),
            summary,
            yahoo: yahooData,
        });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] news-summary error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/momentum
// 動能排行：給一組 ticker 算 1/3/6 個月與 YTD 報酬
router.post('/momentum', async (req, res) => {
    try {
        const { tickers } = req.body || {};
        if (!Array.isArray(tickers) || tickers.length === 0) {
            return res.status(400).json({ error: 'tickers 為必填（陣列）' });
        }
        if (tickers.length > 30) {
            return res.status(400).json({ error: '一次最多 30 檔（避免 quota 爆掉）' });
        }
        const cleaned = tickers.map((t) => String(t || '').trim()).filter(Boolean);
        const rows = await (0, strategyService_1.computeMomentum)(cleaned);
        res.json({ success: true, count: rows.length, rows });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] momentum error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/pair-analysis
// 配對交易：兩檔股票的相關性 / 對沖比 / spread Z-score
router.post('/pair-analysis', async (req, res) => {
    try {
        const { ticker_a, ticker_b, days } = req.body || {};
        if (!ticker_a || !ticker_b || typeof ticker_a !== 'string' || typeof ticker_b !== 'string') {
            return res.status(400).json({ error: 'ticker_a 與 ticker_b 為必填（字串）' });
        }
        const d = Math.max(60, Math.min(2000, Number(days) || 365));
        const result = await (0, strategyService_1.computePairAnalysis)(ticker_a.trim(), ticker_b.trim(), d);
        res.json({ success: true, result });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] pair-analysis error:', message);
        res.status(500).json({ error: message });
    }
});
// POST /api/stocks/indicators
router.post('/indicators', (req, res) => {
    try {
        const { csv } = req.body || {};
        if (!csv || typeof csv !== 'string') {
            return res.status(400).json({ error: 'csv 為必填欄位（字串，格式：日期,收盤）' });
        }
        const points = (0, technicalIndicatorService_1.parsePriceCSV)(csv);
        if (points.length === 0) {
            return res.status(400).json({ error: '無法解析 CSV，請確認格式為「日期,收盤」每行一筆' });
        }
        if (points.length < 30) {
            return res.status(400).json({ error: `資料筆數過少（${points.length} 筆），建議至少 30 筆才能算出有意義的指標` });
        }
        const result = (0, technicalIndicatorService_1.computeIndicators)(points);
        res.json({ success: true, result, disclaimer: stockAnalyzerService_1.STOCK_DISCLAIMER });
    }
    catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[stocks] indicators error:', message);
        res.status(500).json({ error: message });
    }
});
exports.default = router;

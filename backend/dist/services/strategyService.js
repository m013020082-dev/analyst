"use strict";
/**
 * 量化策略：動能排行 + 配對交易
 *
 * 共用 fetchTaiwanStockPrice / fmpHistoricalPrice 抓資料，純函式計算 metrics。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.TW_UNIVERSES = void 0;
exports.computeMomentum = computeMomentum;
exports.discoverPotentialStocks = discoverPotentialStocks;
exports.computePairAnalysis = computePairAnalysis;
const finmindService_1 = require("./finmindService");
const fmpService_1 = require("./fmpService");
const twStockFutures_1 = require("../data/twStockFutures");
async function fetchDailyCloses(ticker, days) {
    const lower = ticker.toLowerCase();
    const tw = lower.replace(/\.tw$/, '');
    const us = lower.replace(/\.us$/, '');
    if (/^\d{4,6}$/.test(tw)) {
        const rows = await (0, finmindService_1.fetchTaiwanStockPrice)(tw, days);
        return {
            market: 'tw',
            symbol: tw,
            rows: rows.map((r) => ({ date: r.date, close: r.close })),
        };
    }
    if (/^[a-z\.\-]{1,8}$/.test(us)) {
        try {
            const rows = await (0, fmpService_1.fmpHistoricalPrice)(us.toUpperCase());
            const cutoff = Date.now() - days * 86400000;
            const filtered = rows
                .filter((r) => new Date(r.date).getTime() >= cutoff)
                .sort((a, b) => (a.date < b.date ? -1 : 1));
            return {
                market: 'us',
                symbol: us.toUpperCase(),
                rows: filtered.map((r) => ({ date: r.date, close: r.price })),
            };
        }
        catch {
            // fallback to FinMind US dataset
            const rows = await (0, finmindService_1.fetchUSStockPrice)(us, days);
            return {
                market: 'us',
                symbol: us.toUpperCase(),
                rows: rows.map((r) => ({ date: r.date, close: r.Close })),
            };
        }
    }
    return { market: 'unknown', symbol: ticker, rows: [] };
}
function returnPct(rows, daysBack) {
    if (rows.length === 0)
        return null;
    const last = rows[rows.length - 1];
    const cutoff = new Date(last.date).getTime() - daysBack * 86400000;
    // 找第一個 date >= cutoff 的 row
    let baseline = null;
    for (const r of rows) {
        if (new Date(r.date).getTime() >= cutoff) {
            baseline = r;
            break;
        }
    }
    if (!baseline || baseline.close <= 0)
        return null;
    return ((last.close - baseline.close) / baseline.close) * 100;
}
function returnYTD(rows) {
    if (rows.length === 0)
        return null;
    const last = rows[rows.length - 1];
    const yearStart = new Date(last.date).getFullYear() + '-01-01';
    let baseline = null;
    for (const r of rows) {
        if (r.date >= yearStart) {
            baseline = r;
            break;
        }
    }
    if (!baseline || baseline.close <= 0)
        return null;
    return ((last.close - baseline.close) / baseline.close) * 100;
}
// 從 eventService 來避免循環依賴：定義在這裡
const TW_NAME_LOCAL = {
    '2330': '台積電', '2454': '聯發科', '3034': '聯詠', '3711': '日月光投控', '2379': '瑞昱',
    '3008': '大立光', '6533': '晶心科', '8112': '至上', '5347': '世界', '6515': '穎崴',
    '3231': '緯創', '2449': '京元電子', '2317': '鴻海', '2354': '鴻準', '2382': '廣達',
    '2308': '台達電', '2412': '中華電', '3017': '奇鋐', '2376': '技嘉', '2353': '宏碁',
    '3037': '欣興', '2474': '可成', '4938': '和碩', '6669': '緯穎', '2882': '國泰金',
    '2881': '富邦金', '2891': '中信金', '2884': '玉山金', '2886': '兆豐金', '2885': '元大金',
    '2890': '永豐金', '5880': '合庫金', '2887': '台新金', '2892': '第一金', '1101': '台泥',
    '1216': '統一', '1301': '台塑', '1303': '南亞', '2002': '中鋼', '2105': '正新',
    '2204': '中華', '2912': '統一超', '9904': '寶成', '2207': '和泰車', '8016': '矽創',
    '3661': '世芯-KY',
};
const TW_FUTURES_NAME_MAP = new Map(twStockFutures_1.TW_STOCK_FUTURES.map((s) => [s.id, s.name]));
function nameOf(ticker, market) {
    if (market === 'tw') {
        return TW_NAME_LOCAL[ticker] || TW_FUTURES_NAME_MAP.get(ticker);
    }
    return undefined;
}
async function computeMomentum(tickers) {
    const out = await Promise.all(tickers.map(async (ticker) => {
        try {
            const { market, symbol, rows } = await fetchDailyCloses(ticker, 365);
            if (rows.length === 0) {
                return {
                    ticker,
                    symbol,
                    market,
                    latest_date: null,
                    latest_close: null,
                    return_1m: null,
                    return_3m: null,
                    return_6m: null,
                    return_ytd: null,
                    error: '找不到資料',
                };
            }
            const last = rows[rows.length - 1];
            return {
                ticker,
                symbol,
                name: nameOf(symbol, market),
                market,
                latest_date: last.date,
                latest_close: last.close,
                return_1m: returnPct(rows, 30),
                return_3m: returnPct(rows, 90),
                return_6m: returnPct(rows, 180),
                return_ytd: returnYTD(rows),
            };
        }
        catch (err) {
            return {
                ticker,
                symbol: ticker,
                market: 'unknown',
                latest_date: null,
                latest_close: null,
                return_1m: null,
                return_3m: null,
                return_6m: null,
                return_ytd: null,
                error: err instanceof Error ? err.message : 'fetch error',
            };
        }
    }));
    return out;
}
function alignByDate(a, b) {
    const mapB = new Map(b.map((r) => [r.date, r.close]));
    const dates = [];
    const closeA = [];
    const closeB = [];
    for (const r of a) {
        const cb = mapB.get(r.date);
        if (cb !== undefined && r.close > 0 && cb > 0) {
            dates.push(r.date);
            closeA.push(r.close);
            closeB.push(cb);
        }
    }
    return { dates, closeA, closeB };
}
function mean(xs) {
    if (xs.length === 0)
        return 0;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
}
function std(xs) {
    if (xs.length < 2)
        return 0;
    const m = mean(xs);
    const v = xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
    return Math.sqrt(v);
}
function correlation(xs, ys) {
    const n = Math.min(xs.length, ys.length);
    if (n < 2)
        return 0;
    const mx = mean(xs);
    const my = mean(ys);
    let num = 0;
    let sx = 0;
    let sy = 0;
    for (let i = 0; i < n; i++) {
        const dx = xs[i] - mx;
        const dy = ys[i] - my;
        num += dx * dy;
        sx += dx * dx;
        sy += dy * dy;
    }
    const denom = Math.sqrt(sx * sy);
    return denom === 0 ? 0 : num / denom;
}
function ols(ys, xs) {
    const n = xs.length;
    const mx = mean(xs);
    const my = mean(ys);
    let num = 0;
    let denom = 0;
    for (let i = 0; i < n; i++) {
        num += (xs[i] - mx) * (ys[i] - my);
        denom += (xs[i] - mx) ** 2;
    }
    const slope = denom === 0 ? 0 : num / denom;
    const intercept = my - slope * mx;
    return { intercept, slope };
}
// 簡易 RSI(14)
function computeRSI(closes, period = 14) {
    if (closes.length < period + 1)
        return null;
    let gain = 0;
    let loss = 0;
    for (let i = closes.length - period; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0)
            gain += diff;
        else
            loss -= diff;
    }
    if (loss === 0)
        return 100;
    const rs = gain / period / (loss / period);
    return 100 - 100 / (1 + rs);
}
// Bollinger Bands(20, 2σ) — 回傳「目前收盤價在 BB 中的位置」
// -1 = 在下軌、0 = 在中線、+1 = 在上軌
function computeBBPosition(closes, period = 20, mult = 2) {
    if (closes.length < period)
        return null;
    const recent = closes.slice(-period);
    const mean = recent.reduce((a, b) => a + b, 0) / period;
    const variance = recent.reduce((s, x) => s + (x - mean) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    if (std === 0)
        return 0;
    const last = closes[closes.length - 1];
    return (last - mean) / (mult * std); // -1 ~ +1（之外是極端值）
}
// 預設 universe（精選清單，避免一次掃太多檔）
const TW_UNIVERSES_BASE = {
    tw_semi: {
        label: '台股半導體',
        tickers: ['2330', '2454', '3034', '3711', '2379', '3008', '6533', '8112', '5347', '6515', '3231', '2449'],
    },
    tw_electronics: {
        label: '台股電子大廠',
        tickers: ['2317', '2354', '2382', '2308', '2412', '3017', '2376', '2353', '3037', '2474', '4938', '6669'],
    },
    tw_finance: {
        label: '台股金融',
        tickers: ['2882', '2881', '2891', '2884', '2886', '2885', '2890', '5880', '2887', '2892'],
    },
    tw_traditional: {
        label: '台股傳產 / 民生',
        tickers: ['1101', '1216', '1301', '1303', '2002', '2105', '2204', '2912', '9904', '2207'],
    },
    tw_ai: {
        label: '台股 AI 受惠概念',
        tickers: ['2330', '2454', '3231', '2376', '3034', '2379', '6669', '6515', '8016', '3661'],
    },
};
// 股票期貨標的全清單（263 檔，期交所 2026/03 更新）— 流動性最高的台股
const TW_FUTURES_TICKERS = twStockFutures_1.TW_STOCK_FUTURES
    .filter((s) => /^\d{4}$/.test(s.id) && !/ETF/i.test(s.name)) // 排除 ETF
    .map((s) => s.id);
exports.TW_UNIVERSES = {
    ...TW_UNIVERSES_BASE,
    tw_all: {
        label: `股期標的全掃描（${TW_FUTURES_TICKERS.length} 檔，3-5 分鐘）`,
        tickers: TW_FUTURES_TICKERS,
    },
};
function computeRevenueScore(rows) {
    if (rows.length === 0) {
        return { latest_revenue: null, latest_yoy: null, yoy_3m_avg: null, positive_yoy_streak: 0 };
    }
    const sorted = [...rows].sort((a, b) => (a.date < b.date ? 1 : -1));
    const yoyList = [];
    for (const r of sorted) {
        const yearAgo = sorted.find((x) => x.revenue_year === r.revenue_year - 1 && x.revenue_month === r.revenue_month);
        if (yearAgo && yearAgo.revenue > 0) {
            yoyList.push(((r.revenue - yearAgo.revenue) / yearAgo.revenue) * 100);
        }
        else {
            yoyList.push(NaN);
        }
    }
    const recentYoy = yoyList.filter((y) => Number.isFinite(y)).slice(0, 3);
    let streak = 0;
    for (const y of yoyList) {
        if (Number.isFinite(y) && y > 0)
            streak++;
        else
            break;
    }
    return {
        latest_revenue: sorted[0].revenue,
        latest_yoy: Number.isFinite(yoyList[0]) ? yoyList[0] : null,
        yoy_3m_avg: recentYoy.length > 0 ? recentYoy.reduce((a, b) => a + b, 0) / recentYoy.length : null,
        positive_yoy_streak: streak,
    };
}
// 將現有訊號合成成 1-3 月「期望漲幅」推估
// 重要：這是訊號延伸推算，不是預測。歷史 backtest 顯示這類混合動能模型的命中率約 50-55%
function estimateForecast(return_3m, return_6m, revenue_yoy_3m, positive_yoy_streak, rsi_14, bb_position) {
    const reasons = [];
    // 各訊號的隱含期望（單位：%，1-3 月區間）
    let trendComp = 0;
    let rsiComp = 0;
    let revisionComp = 0;
    let signalCount = 0;
    // 1. 動能延續：3M 報酬乘 0.3（衰減），但已過 +50% 的回吐風險
    if (return_3m !== null) {
        const overheated = return_3m > 50;
        trendComp = overheated ? -return_3m * 0.15 : return_3m * 0.3;
        if (overheated)
            reasons.push('已大漲，預期回吐');
        else if (return_3m > 10)
            reasons.push('趨勢延續');
        else if (return_3m < -10)
            reasons.push('趨勢偏弱');
        signalCount++;
    }
    // 2. 均值回歸：RSI 極端值
    if (rsi_14 !== null) {
        if (rsi_14 < 30) {
            rsiComp = (35 - rsi_14) * 0.4;
            reasons.push('超賣反彈機會');
        }
        else if (rsi_14 > 70) {
            rsiComp = -(rsi_14 - 65) * 0.3;
            reasons.push('超買回吐風險');
        }
        signalCount++;
    }
    // 3. Bollinger position：極端 mean revert
    if (bb_position !== null) {
        if (bb_position < -1) {
            rsiComp += 3;
            reasons.push('跌破下軌');
        }
        else if (bb_position > 1.5) {
            rsiComp -= 2;
        }
    }
    // 4. 基本面修正：營收連續成長 + YoY 動能
    if (revenue_yoy_3m !== null && positive_yoy_streak >= 3) {
        revisionComp = Math.min(revenue_yoy_3m * 0.05, 8); // cap 8%
        reasons.push(`營收連 ${positive_yoy_streak} 月成長`);
        signalCount++;
    }
    else if (revenue_yoy_3m !== null && revenue_yoy_3m < -5) {
        revisionComp = revenue_yoy_3m * 0.1;
        reasons.push('營收衰退');
        signalCount++;
    }
    if (signalCount === 0)
        return undefined;
    const expected = trendComp + rsiComp + revisionComp;
    // 信心度：訊號數 + 6M 與 3M 一致性
    let confidence = 'low';
    if (signalCount >= 3) {
        if (return_3m !== null && return_6m !== null && Math.sign(return_3m) === Math.sign(return_6m)) {
            confidence = 'high';
        }
        else {
            confidence = 'medium';
        }
    }
    else if (signalCount === 2) {
        confidence = 'medium';
    }
    // 區間：對稱寬度依信心度（low ±15%、medium ±10%、high ±7%）
    const sigma = confidence === 'high' ? 7 : confidence === 'medium' ? 10 : 15;
    return {
        expected_pct: Number(expected.toFixed(1)),
        low_pct: Number((expected - sigma).toFixed(1)),
        high_pct: Number((expected + sigma).toFixed(1)),
        confidence,
        rationale: reasons.slice(0, 3).join('、') || '訊號不足',
    };
}
let _industryMap = null;
let _industryMapAt = 0;
const INDUSTRY_TTL_MS = 24 * 60 * 60 * 1000;
async function getTwIndustryMap() {
    if (_industryMap && Date.now() - _industryMapAt < INDUSTRY_TTL_MS)
        return _industryMap;
    try {
        const all = await (0, finmindService_1.fetchTaiwanStockInfo)();
        const map = new Map();
        for (const r of all) {
            if (r.stock_id && r.industry_category && r.industry_category !== '-') {
                map.set(r.stock_id, r.industry_category);
            }
        }
        _industryMap = map;
        _industryMapAt = Date.now();
        return map;
    }
    catch {
        return _industryMap || new Map();
    }
}
async function discoverPotentialStocks(params) {
    const { tickers, mode } = params;
    const min_yoy = params.min_yoy ?? 10;
    const min_streak = params.min_streak ?? 2;
    const min_price_3m = params.min_price_3m ?? 5;
    const min_price_6m = params.min_price_6m ?? 0;
    // 預抓產業類別 map（FinMind TaiwanStockInfo，24h 快取）
    const industryMap = await getTwIndustryMap();
    // 用 Promise.all 但並行限制（每次最多 5 個）
    // 並行限制：拉到 20（FinMind / FMP 平均都可承受 20+；快取會讓後續呼叫趨近本地 IO）
    const concurrency = tickers.length > 100 ? 20 : tickers.length > 30 ? 15 : 10;
    const results = [];
    for (let i = 0; i < tickers.length; i += concurrency) {
        const batch = tickers.slice(i, i + concurrency);
        const batchResults = await Promise.all(batch.map(async (ticker) => {
            try {
                const isTW = /^\d{4,6}$/.test(ticker.replace(/\.tw$/i, ''));
                const cleanTicker = ticker.replace(/\.tw$/i, '').replace(/\.us$/i, '');
                const pricePromise = fetchDailyCloses(ticker, 200);
                const revenuePromise = isTW ? (0, finmindService_1.fetchMonthRevenue)(cleanTicker, 24).catch(() => []) : Promise.resolve([]);
                const [priceData, revenueRows] = await Promise.all([pricePromise, revenuePromise]);
                const last = priceData.rows[priceData.rows.length - 1];
                const closes = priceData.rows.map((r) => r.close);
                const return3m = returnPct(priceData.rows, 90);
                const return6m = returnPct(priceData.rows, 180);
                const rev = computeRevenueScore(revenueRows);
                const rsi = computeRSI(closes);
                const bbPos = computeBBPosition(closes);
                // 評分（兩者皆 % 形式）
                let score = null;
                if (mode === 'revenue_growth') {
                    score = rev.yoy_3m_avg;
                }
                else if (mode === 'price_momentum') {
                    score = return3m !== null && return6m !== null ? (return3m + return6m) / 2 : return3m;
                }
                else if (mode === 'mean_reversion') {
                    // 越超賣分數越高：score = (30 - RSI) + |bb_position| × 30 (跌破下軌時 bbPos < 0)
                    const rsiPart = rsi !== null ? Math.max(0, 30 - rsi) : 0;
                    const bbPart = bbPos !== null && bbPos < 0 ? Math.abs(bbPos) * 30 : 0;
                    score = rsiPart + bbPart;
                }
                else {
                    // dual：營收 60% + 價格 40%
                    const r = rev.yoy_3m_avg;
                    const p = return3m !== null && return6m !== null ? (return3m + return6m) / 2 : return3m;
                    if (r !== null && p !== null)
                        score = r * 0.6 + p * 0.4;
                    else if (r !== null)
                        score = r;
                    else if (p !== null)
                        score = p;
                }
                // 門檻判斷
                let passes = true;
                if (mode === 'revenue_growth' || mode === 'dual') {
                    if (rev.yoy_3m_avg === null || rev.yoy_3m_avg < min_yoy)
                        passes = false;
                    if (rev.positive_yoy_streak < min_streak)
                        passes = false;
                }
                if (mode === 'price_momentum' || mode === 'dual') {
                    if (return3m === null || return3m < min_price_3m)
                        passes = false;
                    if (return6m === null || return6m < min_price_6m)
                        passes = false;
                }
                if (mode === 'mean_reversion') {
                    // 預設：RSI < 35 或 在下軌附近（bb_pos < -0.7）
                    const rsiOk = rsi !== null && rsi < 35;
                    const bbOk = bbPos !== null && bbPos < -0.7;
                    passes = rsiOk || bbOk;
                }
                const forecast = estimateForecast(return3m, return6m, rev.yoy_3m_avg, rev.positive_yoy_streak, rsi, bbPos);
                return {
                    ticker: cleanTicker,
                    name: nameOf(cleanTicker, priceData.market),
                    industry: priceData.market === 'tw' ? industryMap.get(cleanTicker) : undefined,
                    market: priceData.market,
                    forecast,
                    latest_close: last ? last.close : null,
                    return_3m: return3m,
                    return_6m: return6m,
                    revenue_yoy_latest: rev.latest_yoy,
                    revenue_yoy_3m: rev.yoy_3m_avg,
                    positive_yoy_streak: rev.positive_yoy_streak,
                    rsi_14: rsi,
                    bb_position: bbPos,
                    composite_score: score,
                    passes,
                };
            }
            catch (err) {
                return {
                    ticker,
                    market: 'unknown',
                    latest_close: null,
                    return_3m: null,
                    return_6m: null,
                    revenue_yoy_latest: null,
                    revenue_yoy_3m: null,
                    positive_yoy_streak: 0,
                    rsi_14: null,
                    bb_position: null,
                    composite_score: null,
                    passes: false,
                    error: err instanceof Error ? err.message : 'fetch error',
                };
            }
        }));
        results.push(...batchResults);
    }
    // 排序：先 passes 再 score（高到低）
    results.sort((a, b) => {
        if (a.passes !== b.passes)
            return a.passes ? -1 : 1;
        if (a.composite_score === null)
            return 1;
        if (b.composite_score === null)
            return -1;
        return b.composite_score - a.composite_score;
    });
    return results;
}
async function computePairAnalysis(tickerA, tickerB, days = 365) {
    const [a, b] = await Promise.all([fetchDailyCloses(tickerA, days), fetchDailyCloses(tickerB, days)]);
    const aligned = alignByDate(a.rows, b.rows);
    if (aligned.dates.length < 30) {
        return {
            ticker_a: tickerA,
            ticker_b: tickerB,
            symbol_a: a.symbol,
            symbol_b: b.symbol,
            days,
            count: aligned.dates.length,
            correlation: null,
            hedge_ratio: null,
            intercept: null,
            spread_mean: 0,
            spread_std: 0,
            spread_zscore_now: null,
            signal: 'neutral',
            series: [],
            error: `對齊後資料筆數過少（${aligned.dates.length} 筆，需 30+），請選擇有共同交易日的兩檔（同市場）`,
        };
    }
    const logA = aligned.closeA.map((x) => Math.log(x));
    const logB = aligned.closeB.map((x) => Math.log(x));
    const { intercept, slope: hedgeRatio } = ols(logA, logB);
    const spread = logA.map((a, i) => a - hedgeRatio * logB[i] - intercept);
    const spreadMean = mean(spread);
    const spreadStd = std(spread);
    const spreadZ = spread.map((s) => (spreadStd === 0 ? 0 : (s - spreadMean) / spreadStd));
    const corr = correlation(aligned.closeA, aligned.closeB);
    const zNow = spreadZ[spreadZ.length - 1];
    let signal = 'neutral';
    if (zNow > 2)
        signal = 'short_a_long_b';
    else if (zNow < -2)
        signal = 'long_a_short_b';
    return {
        ticker_a: tickerA,
        ticker_b: tickerB,
        symbol_a: a.symbol,
        symbol_b: b.symbol,
        days,
        count: aligned.dates.length,
        correlation: corr,
        hedge_ratio: hedgeRatio,
        intercept,
        spread_mean: spreadMean,
        spread_std: spreadStd,
        spread_zscore_now: zNow,
        signal,
        series: aligned.dates.map((d, i) => ({
            date: d,
            close_a: aligned.closeA[i],
            close_b: aligned.closeB[i],
            spread: spread[i],
            zscore: spreadZ[i],
        })),
    };
}

"use strict";
/**
 * PTT 股票板輿情
 *
 * 爬 https://www.ptt.cc/bbs/Stock/index.html（含過去 N 頁）
 * 取每篇 title + push 數，AI 萃取 ticker + sentiment
 */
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
exports.fetchPttSentiment = fetchPttSentiment;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const twStockFutures_1 = require("../data/twStockFutures");
const VALID_TICKERS = new Set(twStockFutures_1.TW_STOCK_FUTURES.map((s) => s.id));
const TICKER_TO_NAME = new Map(twStockFutures_1.TW_STOCK_FUTURES.map((s) => [s.id, s.name]));
const CACHE_DIR = path.join(process.cwd(), 'cache');
const PTT_BASE = 'https://www.ptt.cc';
const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    Cookie: 'over18=1',
};
function parsePushCount(raw) {
    const t = raw.trim();
    if (t === '爆')
        return 100;
    if (t === '')
        return 0;
    if (t.startsWith('X')) {
        // X1, X2, ..., X9 = -10 ~ -90; XX = -100
        if (t === 'XX')
            return -100;
        const n = parseInt(t.slice(1), 10);
        if (!isNaN(n))
            return -n * 10;
        return 0;
    }
    const n = parseInt(t, 10);
    if (!isNaN(n))
        return n;
    return 0;
}
async function fetchBoardPage(boardUrl) {
    const res = await fetch(boardUrl, { headers: HEADERS });
    if (!res.ok)
        throw new Error(`PTT HTTP ${res.status}`);
    const html = await res.text();
    const articles = [];
    const itemRe = /<div class="r-ent">([\s\S]*?)<\/div>\s*<\/div>/g;
    let m;
    while ((m = itemRe.exec(html)) !== null) {
        const block = m[1];
        const pushMatch = block.match(/class="nrec">\s*(?:<span[^>]*>([^<]*)<\/span>)?/);
        const titleMatch = block.match(/class="title">[\s\S]*?<a[^>]*>([^<]+)<\/a>/);
        const linkMatch = block.match(/href="([^"]+)"/);
        const dateMatch = block.match(/class="date">([^<]+)</);
        const authorMatch = block.match(/class="author">([^<]+)</);
        if (!titleMatch || !linkMatch)
            continue;
        articles.push({
            title: titleMatch[1].trim(),
            link: linkMatch[1].startsWith('http') ? linkMatch[1] : `${PTT_BASE}${linkMatch[1]}`,
            pushCount: parsePushCount(pushMatch?.[1] || ''),
            date: dateMatch?.[1]?.trim() || '',
            author: authorMatch?.[1]?.trim() || '',
        });
    }
    // 找上一頁連結
    const prevMatch = html.match(/href="([^"]+)"\s*[^>]*>&lsaquo;\s*上頁/);
    const prevUrl = prevMatch ? `${PTT_BASE}${prevMatch[1]}` : null;
    return { articles, prevUrl };
}
const CACHE_FILE = path.join(CACHE_DIR, 'ptt_sentiment.json');
const TTL_MS = 60 * 60 * 1000; // 1h
// 從標題抽 ticker（嚴格：必須是 TW 股期清單）
function extractTickers(title) {
    const out = new Set();
    // 跳過公告 / 水桶 / 自刪 / 板規等管理文
    if (/\[公告\]|水桶|自刪|板規|置底/.test(title))
        return [];
    const re = /(?<![\d])(\d{4})(?![\d])/g;
    let m;
    while ((m = re.exec(title)) !== null) {
        const t = m[1];
        if (!VALID_TICKERS.has(t))
            continue; // 必須在股期清單
        out.add(t);
    }
    // 額外用名稱匹配（部分文章只寫公司名）
    for (const [id, name] of TICKER_TO_NAME) {
        if (name && name.length >= 2 && title.includes(name)) {
            out.add(id);
        }
    }
    return Array.from(out);
}
async function fetchPttSentiment(pages = 3, force = false) {
    if (!force) {
        try {
            const raw = await fs.readFile(CACHE_FILE, 'utf8');
            const j = JSON.parse(raw);
            if (Date.now() - new Date(j.generatedAt).getTime() < TTL_MS)
                return j;
        }
        catch { }
    }
    const allArticles = [];
    let url = `${PTT_BASE}/bbs/Stock/index.html`;
    for (let i = 0; i < pages && url; i++) {
        try {
            const { articles, prevUrl } = await fetchBoardPage(url);
            allArticles.push(...articles);
            url = prevUrl || '';
        }
        catch (e) {
            console.warn('[ptt] page fail:', e instanceof Error ? e.message : e);
            break;
        }
    }
    // 去重
    const seen = new Set();
    const dedup = [];
    for (const a of allArticles) {
        if (!a.link || seen.has(a.link))
            continue;
        seen.add(a.link);
        dedup.push(a);
    }
    // 聚合 ticker mentions
    const tickerMap = new Map();
    for (const a of dedup) {
        const tickers = extractTickers(a.title);
        for (const t of tickers) {
            const b = tickerMap.get(t) || { ticker: t, mentions: 0, pushSum: 0, titles: [] };
            b.mentions += 1;
            b.pushSum += a.pushCount;
            b.titles.push(a.title);
            tickerMap.set(t, b);
        }
    }
    const hotTickers = Array.from(tickerMap.values())
        .filter((t) => t.mentions >= 1)
        .sort((a, b) => b.mentions - a.mentions || b.pushSum - a.pushSum)
        .slice(0, 50);
    const snap = {
        generatedAt: new Date().toISOString(),
        articleCount: dedup.length,
        hotTickers,
        articles: dedup.slice(0, 100),
    };
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(CACHE_FILE, JSON.stringify(snap, null, 2));
    return snap;
}

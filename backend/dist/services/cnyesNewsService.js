"use strict";
/**
 * 鉅亨網新聞搜尋（公開 API，免 key）
 *
 * 端點：https://api.cnyes.com/media/api/v1/search/news?q=...
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.searchCnyesNews = searchCnyesNews;
const CACHE = new Map();
const TTL_MS = 30 * 60 * 1000;
async function searchCnyesNews(query, limit = 15) {
    const cacheKey = `cnyes|${query}|${limit}`;
    const hit = CACHE.get(cacheKey);
    if (hit && Date.now() < hit.expiry)
        return hit.data;
    const url = `https://api.cnyes.com/media/api/v1/search/news?q=${encodeURIComponent(query)}&limit=${limit}`;
    try {
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!res.ok)
            return [];
        const json = (await res.json());
        const items = json.items?.data || [];
        const mapped = items.slice(0, limit).map((it) => ({
            title: it.title,
            link: `https://news.cnyes.com/news/id/${it.newsId}`,
            source: '鉅亨網',
            published_at: it.publishAt ? new Date(it.publishAt * 1000).toISOString() : '',
        }));
        CACHE.set(cacheKey, { data: mapped, expiry: Date.now() + TTL_MS });
        return mapped;
    }
    catch {
        return [];
    }
}

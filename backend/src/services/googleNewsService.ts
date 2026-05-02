/**
 * Google News RSS — 免費、免 API key、可指定語言/地區
 *
 * 用 RSS 搜尋語法（query 包股票名 + 「目標價」/「target price」）
 * 解析 XML 回傳新聞清單
 */

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  published_at: string; // ISO
  snippet?: string;
}

const CACHE = new Map<string, { data: NewsItem[]; expiry: number }>();
const TTL_MS = 30 * 60 * 1000; // 30 min — 新聞變動快

function cacheGet(k: string): NewsItem[] | null {
  const h = CACHE.get(k);
  if (!h || Date.now() > h.expiry) {
    if (h) CACHE.delete(k);
    return null;
  }
  return h.data;
}

function cacheSet(k: string, d: NewsItem[]) {
  if (CACHE.size >= 200) {
    const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 100);
    for (const [key] of oldest) CACHE.delete(key);
  }
  CACHE.set(k, { data: d, expiry: Date.now() + TTL_MS });
}

// 簡單 XML item 解析（不依賴外部套件）
function parseRss(xml: string): NewsItem[] {
  const items: NewsItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  const titleRegex = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/;
  const linkRegex = /<link>([\s\S]*?)<\/link>/;
  const pubDateRegex = /<pubDate>([\s\S]*?)<\/pubDate>/;
  const sourceRegex = /<source[^>]*>([\s\S]*?)<\/source>/;
  const descRegex = /<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/;

  let m: RegExpExecArray | null;
  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1];
    const title = titleRegex.exec(block)?.[1]?.trim() || '';
    const link = linkRegex.exec(block)?.[1]?.trim() || '';
    const pubDate = pubDateRegex.exec(block)?.[1]?.trim() || '';
    const src = sourceRegex.exec(block)?.[1]?.trim() || '';
    const desc = descRegex.exec(block)?.[1]?.trim() || '';
    // 從 description 抽純文字片段
    const snippetClean = desc.replace(/<[^>]+>/g, '').slice(0, 200);
    items.push({
      title: title.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
      link,
      source: src || 'Google News',
      published_at: pubDate ? new Date(pubDate).toISOString() : '',
      snippet: snippetClean || undefined,
    });
  }
  return items;
}

export async function searchGoogleNews(
  query: string,
  opts: { lang?: string; country?: string; limit?: number } = {}
): Promise<NewsItem[]> {
  const lang = opts.lang || 'zh-TW';
  const country = opts.country || 'TW';
  const limit = opts.limit || 15;
  const cacheKey = `${query}|${lang}|${country}`;
  const hit = cacheGet(cacheKey);
  if (hit) return hit.slice(0, limit);

  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${lang}&gl=${country}&ceid=${country}:${lang.split('-')[1] || 'zh'}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Google News HTTP ${res.status}`);
  const xml = await res.text();
  const items = parseRss(xml);
  cacheSet(cacheKey, items);
  return items.slice(0, limit);
}

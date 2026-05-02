/**
 * Threads 台股輿情爬蟲
 *
 * 用 Playwright + .env 內的 cookies 開瀏覽器，搜尋台股關鍵字，抓貼文 + 喜歡數
 *
 * 需要 .env：THREADS_SESSIONID / THREADS_DS_USER_ID / THREADS_CSRFTOKEN / THREADS_MID / THREADS_IG_DID
 */

import { chromium, Browser, BrowserContext } from 'playwright';
import * as fs from 'fs/promises';
import * as path from 'path';
import { TW_STOCK_FUTURES } from '../data/twStockFutures';

const CACHE_DIR = path.join(process.cwd(), 'cache');
const CACHE_FILE = path.join(CACHE_DIR, 'threads_sentiment.json');
const TTL_MS = 60 * 60 * 1000; // 1h

const VALID_TICKERS = new Set(TW_STOCK_FUTURES.map((s) => s.id));
const TICKER_TO_NAME = new Map(TW_STOCK_FUTURES.map((s) => [s.id, s.name]));

export interface ThreadsPost {
  username: string;
  content: string;
  postUrl: string;
  likeCount?: number;
  publishedAt?: string;
  tickers: string[];
}

export interface ThreadsSentimentSnapshot {
  generatedAt: string;
  query: string;
  postCount: number;
  hotTickers: { ticker: string; mentions: number; engagementSum: number; samples: string[] }[];
  posts: ThreadsPost[];
}

function extractTickers(content: string): string[] {
  const out = new Set<string>();
  const re = /(?<![\d])(\d{4})(?![\d])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    if (VALID_TICKERS.has(m[1])) out.add(m[1]);
  }
  for (const [id, name] of TICKER_TO_NAME) {
    if (name && name.length >= 2 && content.includes(name)) out.add(id);
  }
  return Array.from(out);
}

async function makeContext(browser: Browser): Promise<BrowserContext> {
  const cookies = [
    { name: 'sessionid', value: process.env.THREADS_SESSIONID || '', domain: '.threads.com', path: '/', secure: true, httpOnly: true, sameSite: 'None' as const },
    { name: 'ds_user_id', value: process.env.THREADS_DS_USER_ID || '', domain: '.threads.com', path: '/', secure: true, httpOnly: false, sameSite: 'None' as const },
    { name: 'csrftoken', value: process.env.THREADS_CSRFTOKEN || '', domain: '.threads.com', path: '/', secure: true, httpOnly: false, sameSite: 'None' as const },
    { name: 'mid', value: process.env.THREADS_MID || '', domain: '.threads.com', path: '/', secure: true, httpOnly: false, sameSite: 'None' as const },
    { name: 'ig_did', value: process.env.THREADS_IG_DID || '', domain: '.threads.com', path: '/', secure: true, httpOnly: true, sameSite: 'None' as const },
  ].filter((c) => c.value);

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 900 },
  });
  await context.addCookies(cookies);
  return context;
}

async function searchOne(context: BrowserContext, query: string, maxScroll = 3): Promise<ThreadsPost[]> {
  const page = await context.newPage();
  const url = `https://www.threads.com/search?q=${encodeURIComponent(query)}&serp_type=default`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForTimeout(3000);

  // 滾動以載入更多
  for (let i = 0; i < maxScroll; i++) {
    await page.evaluate(() => window.scrollBy(0, 1500));
    await page.waitForTimeout(1500);
  }

  // 抓貼文：每個 article 元素
  const posts = await page.evaluate(() => {
    const out: { username: string; content: string; postUrl: string; likeCount?: number; publishedAt?: string }[] = [];
    const seen = new Set<string>();
    document.querySelectorAll('div[data-pressable-container="true"], article, div[role="article"]').forEach((el) => {
      // 找連結
      const links = el.querySelectorAll('a[href*="/post/"]');
      let postUrl = '';
      for (const l of Array.from(links)) {
        const href = l.getAttribute('href');
        if (href && href.includes('/post/')) { postUrl = href.startsWith('http') ? href : `https://www.threads.com${href}`; break; }
      }
      if (!postUrl || seen.has(postUrl)) return;
      seen.add(postUrl);

      // 找 username（@xxx）
      const usernameLink = el.querySelector('a[href^="/@"]');
      const username = usernameLink?.textContent?.trim() || '';

      // 找內文
      let content = '';
      const possibleContent = el.querySelectorAll('span[dir="auto"]');
      for (const c of Array.from(possibleContent)) {
        const t = c.textContent?.trim() || '';
        if (t.length > content.length && t.length < 5000) content = t;
      }

      // 找 like / 留言數（多策略：aria-label / svg 旁數字 / text）
      let likeCount: number | undefined;
      // Strategy 1: 找 svg 旁邊的數字 span
      const svgs = el.querySelectorAll('svg');
      for (const svg of Array.from(svgs)) {
        const parent = svg.parentElement?.parentElement;
        if (!parent) continue;
        const labels = parent.querySelectorAll('span[dir="auto"], span:not([dir])');
        for (const l of Array.from(labels)) {
          const t = (l.textContent || '').trim();
          const m = t.match(/^(\d+(?:[.,]\d+)?)([kKM萬]?)$/);
          if (m && !likeCount) {
            let n = parseFloat(m[1].replace(',', ''));
            const u = m[2];
            if (u === 'k' || u === 'K') n *= 1000;
            else if (u === 'M') n *= 1000000;
            else if (u === '萬') n *= 10000;
            if (n >= 1 && n < 10_000_000) likeCount = Math.round(n);
          }
        }
        if (likeCount) break;
      }
      // Strategy 2: aria-label / title
      if (!likeCount) {
        const ariaButtons = el.querySelectorAll('[aria-label]');
        for (const b of Array.from(ariaButtons)) {
          const a = b.getAttribute('aria-label') || '';
          const m = a.match(/(\d+(?:[.,]\d+)?)\s*(?:like|讚|喜歡)/i);
          if (m) {
            likeCount = Math.round(parseFloat(m[1].replace(',', '')));
            break;
          }
        }
      }

      // 時間
      const time = el.querySelector('time');
      const publishedAt = time?.getAttribute('datetime') || time?.textContent || '';

      if (content && content.length > 5) {
        out.push({ username, content, postUrl, likeCount, publishedAt });
      }
    });
    return out;
  });

  await page.close();
  return posts.map((p) => ({ ...p, tickers: extractTickers(p.content) }));
}

export async function fetchThreadsSentiment(force = false): Promise<ThreadsSentimentSnapshot> {
  if (!force) {
    try {
      const raw = await fs.readFile(CACHE_FILE, 'utf8');
      const j = JSON.parse(raw) as ThreadsSentimentSnapshot;
      if (Date.now() - new Date(j.generatedAt).getTime() < TTL_MS) return j;
    } catch {}
  }

  if (!process.env.THREADS_SESSIONID) {
    throw new Error('THREADS_SESSIONID 未設定');
  }

  const queries = ['台股', '股票', '台積電 目標價', '個股 分析'];
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await makeContext(browser);
    const allPosts: ThreadsPost[] = [];
    for (const q of queries) {
      try {
        const posts = await searchOne(context, q, 3);
        for (const p of posts) {
          if (!allPosts.find((x) => x.postUrl === p.postUrl)) allPosts.push(p);
        }
      } catch (e) {
        console.warn('[threads] query failed:', q, e instanceof Error ? e.message : e);
      }
    }
    await context.close();

    // 聚合 ticker
    const tickerMap = new Map<string, { ticker: string; mentions: number; engagementSum: number; samples: string[] }>();
    for (const p of allPosts) {
      for (const t of p.tickers) {
        const b = tickerMap.get(t) || { ticker: t, mentions: 0, engagementSum: 0, samples: [] };
        b.mentions += 1;
        b.engagementSum += p.likeCount || 0;
        if (b.samples.length < 3) b.samples.push(p.content.slice(0, 120));
        tickerMap.set(t, b);
      }
    }
    const hotTickers = Array.from(tickerMap.values())
      .sort((a, b) => b.mentions - a.mentions || b.engagementSum - a.engagementSum)
      .slice(0, 50);

    const snap: ThreadsSentimentSnapshot = {
      generatedAt: new Date().toISOString(),
      query: queries.join(' / '),
      postCount: allPosts.length,
      hotTickers,
      posts: allPosts.slice(0, 80),
    };
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(CACHE_FILE, JSON.stringify(snap, null, 2));
    return snap;
  } finally {
    await browser.close();
  }
}

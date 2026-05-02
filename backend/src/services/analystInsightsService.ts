/**
 * 分析師風向資料庫
 *
 * 流程：
 *   1. 多查詢搜尋 top 影片（dedup → top 30）
 *   2. Top 10 影片（依 weight）抓字幕
 *   3. AI 個別摘要 → 提股票 / 目標價 / 大盤觀點
 *   4. AI 聚合 → top picks / 共識 / 大盤
 *   5. 6h cache 落檔
 *
 * weight = log10(views+1) × exp(-daysOld / 3)
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { searchYoutube, YoutubeVideo } from './youtubeService';
import { getTranscript } from './youtubeTranscriptService';
import { fetchPttSentiment } from './pttSentimentService';
import Anthropic from '@anthropic-ai/sdk';

const CACHE_DIR = path.join(process.cwd(), 'cache');
const CACHE_FILE = path.join(CACHE_DIR, 'analyst_insights.json');
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h

const QUERIES = [
  // 通用
  '台股 目標價',
  '台股 盤後 分析',
  '個股分析 目標價',
  '大盤 走勢 分析',
  // 產業 / 題材
  'AI 半導體 台股',
  'AI 伺服器 台股',
  'CPO 散熱 ABF',
  '記憶體 DRAM 台股',
  '載板 PCB 台股',
  // 機構 / 風向
  '外資 法人 籌碼',
  '法說會 EPS',
  '台積電 走勢',
  // 中文財經頻道熱門關鍵字
  '股市 解盤 分析師',
  '盤前 預測 台股',
  '台股 投資 觀點',
];

interface VideoDigest {
  videoId: string;
  title: string;
  channel: string;
  publishedAt: string;
  viewCount: number;
  weight: number;
  digest: {
    stocks: { ticker: string; name: string; target_prices: number[]; stance: 'buy' | 'hold' | 'sell' | 'neutral' }[];
    market_view: 'up' | 'down' | 'sideways' | 'unclear';
    summary: string;
  } | null;
}

export interface AggregatedInsights {
  generatedAt: string;
  videoCount: number;
  digestedCount: number;
  market_consensus: {
    up: number;
    down: number;
    sideways: number;
    verdict: 'bullish' | 'bearish' | 'mixed';
    notes: string[];
  };
  top_picks: {
    ticker: string;
    name: string;
    weighted_mentions: number;
    raw_mentions: number;
    target_prices: number[];
    target_consensus: number | null;
    stance_buy: number;
    stance_sell: number;
    one_liner: string;
    ptt_mentions?: number;       // PTT 股票板提及次數
    ptt_push_sum?: number;       // 推 - 噓 總和
  }[];
  ptt_meta?: {
    article_count: number;
    generated_at: string;
  };
  videos: {
    videoId: string;
    title: string;
    channel: string;
    publishedAt: string;
    viewCount: number;
    weight: number;
    url: string;
    has_digest: boolean;
  }[];
}

let _client: Anthropic | null = null;
function getMmClient(): Anthropic {
  if (_client) return _client;
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const baseURL = process.env.MINIMAX_BASE_URL || 'https://api.minimaxi.com/anthropic';
  if (!apiKey) throw new Error('MINIMAX_API_KEY 未設定');
  _client = new Anthropic({ apiKey, baseURL });
  return _client;
}

function getMmModel(): string {
  return process.env.MINIMAX_MODEL || 'MiniMax-M2.7-highspeed';
}

async function callAI(prompt: string, maxTokens = 4096): Promise<string> {
  const r = await getMmClient().messages.create({
    model: getMmModel(),
    max_tokens: maxTokens,
    system: '請嚴格使用繁體中文（台灣用字）回答。回覆 JSON 時不要有 markdown 外框，只輸出 raw JSON。',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
  });
  const text = r.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('\n');
  return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

function extractJson<T>(raw: string): T | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as T;
  } catch {
    return null;
  }
}

function computeWeight(viewCount: number, publishedAt: string): number {
  const daysOld = (Date.now() - new Date(publishedAt).getTime()) / 86400_000;
  return Math.log10((viewCount || 0) + 1) * Math.exp(-Math.max(0, daysOld) / 3);
}

async function fetchAllTrendingVideos(days = 7): Promise<YoutubeVideo[]> {
  const all = new Map<string, YoutubeVideo>();
  for (const q of QUERIES) {
    try {
      const vids = await searchYoutube(q, { maxResults: 25, daysBack: days, order: 'viewCount' });
      for (const v of vids) {
        if (!all.has(v.videoId)) all.set(v.videoId, v);
      }
    } catch (e) {
      console.warn('[insights] search failed:', q, e instanceof Error ? e.message : e);
    }
  }
  // 排除標題明顯不相關
  const excluded = /色情|情趣|賭博|博弈|歌唱|遊戲|抖音|tiktok|GTA/i;
  const filtered = Array.from(all.values()).filter((v) => !excluded.test(v.title));
  // 排序：weight 由大到小
  filtered.sort((a, b) => computeWeight(b.viewCount || 0, b.publishedAt) - computeWeight(a.viewCount || 0, a.publishedAt));
  // 母體擴大到 50（top 20 跑 AI、其餘 30 列 metadata）
  return filtered.slice(0, 50);
}

async function digestSingleVideo(video: YoutubeVideo): Promise<VideoDigest> {
  const weight = computeWeight(video.viewCount || 0, video.publishedAt);
  const base: VideoDigest = {
    videoId: video.videoId,
    title: video.title,
    channel: video.channel,
    publishedAt: video.publishedAt,
    viewCount: video.viewCount || 0,
    weight,
    digest: null,
  };
  let transcript: string;
  try {
    const t = await getTranscript(video.videoId);
    transcript = t?.text || '';
  } catch {
    transcript = '';
  }
  // 沒字幕 → 用標題 + 描述當代理
  const corpus = transcript || `${video.title}\n${video.description || ''}`;
  if (!corpus || corpus.length < 80) return base;

  // 截最多 8000 字（避免 token 爆）
  const truncated = corpus.slice(0, 8000);

  const prompt = `以下是一支台股分析師 YouTube 影片的逐字稿（或標題+描述）。請提取結構化資訊。

頻道：${video.channel}
標題：${video.title}
發布：${video.publishedAt.slice(0, 10)}

逐字稿：
${truncated}

請輸出以下 JSON：
{
  "stocks": [
    {
      "ticker": "4 位數股號（找不到填空字串）",
      "name": "公司中文名",
      "target_prices": [影片中提到的目標價數字陣列，沒提就空陣列],
      "stance": "buy / hold / sell / neutral（依分析師對該股的態度）"
    }
  ],
  "market_view": "up / down / sideways / unclear（分析師對大盤未來方向的看法）",
  "summary": "60 字內：這支影片的核心觀點"
}

注意：
- stocks 列表只放分析師明確點名分析的股票（純報明牌不算），最多 5 檔
- target_prices 只取數字（例如「目標價 3030」就放 3030），不要寫文字
- 找不到時 ticker 填 "" 或 stocks 給 []
- 不要捏造資訊`;

  try {
    const raw = await callAI(prompt, 2048);
    const parsed = extractJson<VideoDigest['digest']>(raw);
    if (parsed) base.digest = parsed;
  } catch (e) {
    console.warn('[insights] digest failed:', video.videoId, e instanceof Error ? e.message : e);
  }
  return base;
}

function aggregateDigests(digests: VideoDigest[]): AggregatedInsights {
  // 大盤共識 — 加權
  let upWeight = 0, downWeight = 0, sidewaysWeight = 0;
  const marketNotes: string[] = [];
  for (const d of digests) {
    if (!d.digest) continue;
    if (d.digest.market_view === 'up') upWeight += d.weight;
    else if (d.digest.market_view === 'down') downWeight += d.weight;
    else if (d.digest.market_view === 'sideways') sidewaysWeight += d.weight;
    if (d.digest.summary) marketNotes.push(`${d.channel}：${d.digest.summary}`);
  }
  const total = upWeight + downWeight + sidewaysWeight || 1;
  const upPct = upWeight / total;
  const downPct = downWeight / total;
  const verdict: AggregatedInsights['market_consensus']['verdict'] =
    upPct > 0.5 ? 'bullish' : downPct > 0.4 ? 'bearish' : 'mixed';

  // 個股聚合：依 ticker 合併
  type StockBucket = {
    ticker: string;
    name: string;
    weighted_mentions: number;
    raw_mentions: number;
    target_prices: number[];
    stance_buy: number;
    stance_sell: number;
    summaries: string[];
  };
  const stockMap = new Map<string, StockBucket>();
  for (const d of digests) {
    if (!d.digest) continue;
    for (const s of d.digest.stocks) {
      const key = s.ticker || s.name || '';
      if (!key) continue;
      let bucket = stockMap.get(key);
      if (!bucket) {
        bucket = {
          ticker: s.ticker || '',
          name: s.name || '',
          weighted_mentions: 0,
          raw_mentions: 0,
          target_prices: [],
          stance_buy: 0,
          stance_sell: 0,
          summaries: [],
        };
        stockMap.set(key, bucket);
      }
      bucket.weighted_mentions += d.weight;
      bucket.raw_mentions += 1;
      bucket.target_prices.push(...(s.target_prices || []).filter((n) => typeof n === 'number' && n > 0));
      if (s.stance === 'buy') bucket.stance_buy += d.weight;
      if (s.stance === 'sell') bucket.stance_sell += d.weight;
      if (d.digest.summary) bucket.summaries.push(d.digest.summary);
    }
  }

  const top_picks = Array.from(stockMap.values())
    .sort((a, b) => b.weighted_mentions - a.weighted_mentions)
    .slice(0, 30)
    .map((b) => ({
      ticker: b.ticker,
      name: b.name,
      weighted_mentions: Number(b.weighted_mentions.toFixed(2)),
      raw_mentions: b.raw_mentions,
      target_prices: b.target_prices,
      target_consensus: b.target_prices.length > 0
        ? Number((b.target_prices.reduce((a, c) => a + c, 0) / b.target_prices.length).toFixed(1))
        : null,
      stance_buy: Number(b.stance_buy.toFixed(2)),
      stance_sell: Number(b.stance_sell.toFixed(2)),
      one_liner: b.summaries[0] || '',
    }));

  return {
    generatedAt: new Date().toISOString(),
    videoCount: digests.length,
    digestedCount: digests.filter((d) => !!d.digest).length,
    market_consensus: {
      up: Math.round(upPct * 100),
      down: Math.round(downPct * 100),
      sideways: Math.round((sidewaysWeight / total) * 100),
      verdict,
      notes: marketNotes.slice(0, 5),
    },
    top_picks,
    videos: digests.map((d) => ({
      videoId: d.videoId,
      title: d.title,
      channel: d.channel,
      publishedAt: d.publishedAt,
      viewCount: d.viewCount,
      weight: Number(d.weight.toFixed(2)),
      url: `https://www.youtube.com/watch?v=${d.videoId}`,
      has_digest: !!d.digest,
    })),
  };
}

async function loadCache(): Promise<AggregatedInsights | null> {
  try {
    const raw = await fs.readFile(CACHE_FILE, 'utf8');
    const j = JSON.parse(raw) as AggregatedInsights;
    const age = Date.now() - new Date(j.generatedAt).getTime();
    if (age < CACHE_TTL_MS) return j;
    return null;
  } catch {
    return null;
  }
}

async function saveCache(data: AggregatedInsights): Promise<void> {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(CACHE_FILE, JSON.stringify(data, null, 2));
}

let _runningPromise: Promise<AggregatedInsights> | null = null;

export async function getAnalystInsights(force = false): Promise<AggregatedInsights> {
  if (!force) {
    const cached = await loadCache();
    if (cached) return cached;
  }
  if (_runningPromise) return _runningPromise;

  _runningPromise = (async () => {
    try {
      // 平行：YouTube 抓影片 + PTT 抓輿情
      const [videos, pttSnap] = await Promise.all([
        fetchAllTrendingVideos(7),
        fetchPttSentiment(3, false).catch(() => null),
      ]);

      const topForAI = videos.slice(0, 20);
      const restMeta = videos.slice(20);
      const digestsTop = await Promise.all(topForAI.map((v) => digestSingleVideo(v)));
      const restDigests: VideoDigest[] = restMeta.map((v) => ({
        videoId: v.videoId,
        title: v.title,
        channel: v.channel,
        publishedAt: v.publishedAt,
        viewCount: v.viewCount || 0,
        weight: computeWeight(v.viewCount || 0, v.publishedAt),
        digest: null,
      }));
      const allDigests = [...digestsTop, ...restDigests];
      const aggregated = aggregateDigests(allDigests);

      // Merge PTT sentiment per ticker
      if (pttSnap) {
        const pttMap = new Map(pttSnap.hotTickers.map((t) => [t.ticker, t]));
        for (const p of aggregated.top_picks) {
          const ptt = pttMap.get(p.ticker);
          if (ptt) {
            p.ptt_mentions = ptt.mentions;
            p.ptt_push_sum = ptt.pushSum;
          } else {
            p.ptt_mentions = 0;
            p.ptt_push_sum = 0;
          }
        }
        // PTT 還討論到但不在 youtube top_picks 的，補進去
        const existingTickers = new Set(aggregated.top_picks.map((p) => p.ticker));
        for (const t of pttSnap.hotTickers.slice(0, 10)) {
          if (!existingTickers.has(t.ticker) && t.mentions >= 2) {
            aggregated.top_picks.push({
              ticker: t.ticker,
              name: '',
              weighted_mentions: 0,
              raw_mentions: 0,
              target_prices: [],
              target_consensus: null,
              stance_buy: 0,
              stance_sell: 0,
              one_liner: `PTT 提及 ${t.mentions} 次，推 ${t.pushSum} 票`,
              ptt_mentions: t.mentions,
              ptt_push_sum: t.pushSum,
            });
          }
        }
        // 重排（YouTube 優先 + PTT 加分）
        aggregated.top_picks.sort((a, b) => {
          const aScore = a.weighted_mentions + (a.ptt_mentions || 0) * 0.5;
          const bScore = b.weighted_mentions + (b.ptt_mentions || 0) * 0.5;
          return bScore - aScore;
        });
        aggregated.ptt_meta = {
          article_count: pttSnap.articleCount,
          generated_at: pttSnap.generatedAt,
        };
      }

      await saveCache(aggregated);
      return aggregated;
    } finally {
      _runningPromise = null;
    }
  })();

  return _runningPromise;
}

export async function getCachedInsights(): Promise<AggregatedInsights | null> {
  return loadCache();
}

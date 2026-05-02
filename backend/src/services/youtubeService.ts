/**
 * YouTube Data API v3 — 搜尋台股分析師影片
 *
 * 用 API key（YOUTUBE_API_KEY）+ regionCode=TW + relevanceLanguage=zh
 * 依 viewCount 排序找熱門影片
 */

const BASE = 'https://www.googleapis.com/youtube/v3';

function getKey(): string {
  const k = process.env.YOUTUBE_API_KEY || '';
  if (!k) throw new Error('YOUTUBE_API_KEY 未設定');
  return k;
}

export interface YoutubeVideo {
  videoId: string;
  title: string;
  description: string;
  channel: string;
  channelId: string;
  publishedAt: string;
  url: string;
  thumbnail?: string;
  viewCount?: number;
  likeCount?: number;
}

const CACHE = new Map<string, { data: YoutubeVideo[]; expiry: number }>();
const TTL_MS = 60 * 60 * 1000; // 1h

interface YoutubeSearchItem {
  id: { videoId: string };
  snippet: {
    title: string;
    description: string;
    channelTitle: string;
    channelId: string;
    publishedAt: string;
    thumbnails?: { medium?: { url: string }; default?: { url: string } };
  };
}

interface YoutubeStatsItem {
  id: string;
  statistics?: { viewCount?: string; likeCount?: string };
}

export async function searchYoutube(
  query: string,
  opts: { maxResults?: number; daysBack?: number; order?: 'viewCount' | 'date' | 'relevance' } = {}
): Promise<YoutubeVideo[]> {
  const maxResults = Math.min(50, opts.maxResults || 20);
  const order = opts.order || 'viewCount';
  const daysBack = opts.daysBack || 90;

  const cacheKey = `${query}|${maxResults}|${order}|${daysBack}`;
  const hit = CACHE.get(cacheKey);
  if (hit && Date.now() < hit.expiry) return hit.data;

  const publishedAfter = new Date(Date.now() - daysBack * 86400_000).toISOString();

  // Step 1: search
  const searchUrl = `${BASE}/search?part=snippet&q=${encodeURIComponent(query)}&type=video&order=${order}&relevanceLanguage=zh&regionCode=TW&maxResults=${maxResults}&publishedAfter=${publishedAfter}&key=${getKey()}`;
  const searchRes = await fetch(searchUrl);
  if (!searchRes.ok) throw new Error(`YouTube search HTTP ${searchRes.status}`);
  const searchJson = (await searchRes.json()) as { items?: YoutubeSearchItem[] };
  const items = searchJson.items || [];

  if (items.length === 0) {
    CACHE.set(cacheKey, { data: [], expiry: Date.now() + TTL_MS });
    return [];
  }

  // Step 2: 補 viewCount / likeCount (一次拉所有 videoId)
  const videoIds = items.map((it) => it.id.videoId).filter(Boolean).join(',');
  const statsUrl = `${BASE}/videos?part=statistics&id=${videoIds}&key=${getKey()}`;
  let statsMap = new Map<string, { viewCount?: number; likeCount?: number }>();
  try {
    const statsRes = await fetch(statsUrl);
    if (statsRes.ok) {
      const statsJson = (await statsRes.json()) as { items?: YoutubeStatsItem[] };
      for (const s of statsJson.items || []) {
        statsMap.set(s.id, {
          viewCount: s.statistics?.viewCount ? parseInt(s.statistics.viewCount, 10) : undefined,
          likeCount: s.statistics?.likeCount ? parseInt(s.statistics.likeCount, 10) : undefined,
        });
      }
    }
  } catch {
    // 忽略 stats 失敗
  }

  const videos: YoutubeVideo[] = items.map((it) => {
    const stats = statsMap.get(it.id.videoId) || {};
    return {
      videoId: it.id.videoId,
      title: it.snippet.title,
      description: it.snippet.description || '',
      channel: it.snippet.channelTitle,
      channelId: it.snippet.channelId,
      publishedAt: it.snippet.publishedAt,
      url: `https://www.youtube.com/watch?v=${it.id.videoId}`,
      thumbnail: it.snippet.thumbnails?.medium?.url || it.snippet.thumbnails?.default?.url,
      viewCount: stats.viewCount,
      likeCount: stats.likeCount,
    };
  });

  // 依 viewCount 重排（保險）
  videos.sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));

  CACHE.set(cacheKey, { data: videos, expiry: Date.now() + TTL_MS });
  return videos;
}

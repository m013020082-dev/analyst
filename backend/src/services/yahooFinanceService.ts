/**
 * Yahoo Finance 分析師共識目標價（免費，免 API key）
 *
 * 透過 yahoo-finance2 npm 套件抓 financialData 模組：
 *   - currentPrice / targetMeanPrice / targetHighPrice / targetLowPrice / numberOfAnalystOpinions
 *
 * TW 標的：上市用 .TW，上櫃用 .TWO（自動 fallback）
 * US 標的：直接傳 ticker 即可
 */

import YahooFinance from 'yahoo-finance2';

let _yf: InstanceType<typeof YahooFinance> | null = null;
function getYf(): InstanceType<typeof YahooFinance> {
  if (!_yf) {
    _yf = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
  }
  return _yf;
}

export interface AnalystTarget {
  symbol: string;            // 實際使用的 Yahoo 符號（含 .TW / .TWO 後綴）
  current_price: number | null;
  target_mean: number | null;
  target_high: number | null;
  target_low: number | null;
  target_median: number | null;
  analyst_count: number | null;
}

// In-memory cache（24h TTL — 分析師目標價變化不快）
const CACHE = new Map<string, { data: AnalystTarget | null; expiry: number }>();
const TTL_MS = 24 * 60 * 60 * 1000;

function cacheGet(k: string): AnalystTarget | null | undefined {
  const h = CACHE.get(k);
  if (!h) return undefined;
  if (Date.now() > h.expiry) {
    CACHE.delete(k);
    return undefined;
  }
  return h.data;
}

function cacheSet(k: string, d: AnalystTarget | null) {
  if (CACHE.size >= 500) {
    const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 250);
    for (const [key] of oldest) CACHE.delete(key);
  }
  CACHE.set(k, { data: d, expiry: Date.now() + TTL_MS });
}

async function fetchOne(symbol: string): Promise<AnalystTarget | null> {
  try {
    const r = await getYf().quoteSummary(symbol, { modules: ['financialData'] });
    const fd = r.financialData;
    if (!fd) return null;
    return {
      symbol,
      current_price: typeof fd.currentPrice === 'number' ? fd.currentPrice : null,
      target_mean: typeof fd.targetMeanPrice === 'number' ? fd.targetMeanPrice : null,
      target_high: typeof fd.targetHighPrice === 'number' ? fd.targetHighPrice : null,
      target_low: typeof fd.targetLowPrice === 'number' ? fd.targetLowPrice : null,
      target_median: typeof fd.targetMedianPrice === 'number' ? fd.targetMedianPrice : null,
      analyst_count: typeof fd.numberOfAnalystOpinions === 'number' ? fd.numberOfAnalystOpinions : null,
    };
  } catch {
    return null;
  }
}

/**
 * 給原始 ticker，自動偵測市場與後綴
 *   - 4-6 數字 → 嘗試 .TW（上市），失敗 fallback .TWO（上櫃）
 *   - 字母 → US 直接查
 */
export async function getAnalystTarget(ticker: string): Promise<AnalystTarget | null> {
  const t = ticker.trim();
  if (!t) return null;
  const cleanTw = t.replace(/\.tw$/i, '').replace(/\.two$/i, '');
  const isTw = /^\d{4,6}$/.test(cleanTw);

  const cacheKey = `target|${t}`;
  const hit = cacheGet(cacheKey);
  if (hit !== undefined) return hit;

  if (isTw) {
    // 先試 .TW
    let r = await fetchOne(`${cleanTw}.TW`);
    if (!r || r.target_mean === null) {
      // fallback .TWO（上櫃）
      const r2 = await fetchOne(`${cleanTw}.TWO`);
      if (r2) r = r2;
    }
    cacheSet(cacheKey, r);
    return r;
  }

  // US
  const sym = t.replace(/\.us$/i, '').toUpperCase();
  const r = await fetchOne(sym);
  cacheSet(cacheKey, r);
  return r;
}

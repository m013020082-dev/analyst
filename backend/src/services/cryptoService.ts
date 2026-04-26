/**
 * 加密幣資料：直接打 Binance public REST API（無需金鑰）
 *
 * Doc: https://developers.binance.com/docs/binance-spot-api-docs/rest-api
 */

interface BinanceKline {
  openTime: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

const CACHE = new Map<string, { data: unknown; expiry: number }>();
const TTL = 5 * 60 * 1000;

function cacheGet<T>(k: string): T | null {
  const h = CACHE.get(k);
  if (!h || Date.now() > h.expiry) {
    if (h) CACHE.delete(k);
    return null;
  }
  return h.data as T;
}

function cacheSet<T>(k: string, d: T) {
  if (CACHE.size >= 100) {
    const oldest = [...CACHE.entries()].sort((a, b) => a[1].expiry - b[1].expiry).slice(0, 50);
    for (const [key] of oldest) CACHE.delete(key);
  }
  CACHE.set(k, { data: d, expiry: Date.now() + TTL });
}

/**
 * 標準化 ticker 為 Binance symbol。
 * 接受：BTC、BTC-USD、BTC/USDT、BTCUSDT
 * 全部標準化為 BTCUSDT。
 */
export function normalizeBinanceSymbol(input: string): string | null {
  let s = input.toUpperCase().replace(/[\/\-]/g, '');
  if (/^[A-Z]+USDT?$/.test(s)) {
    if (s.endsWith('USD') && !s.endsWith('USDT')) s = s.slice(0, -3) + 'USDT';
    return s;
  }
  // 純幣名（BTC、ETH 等）→ 預設加 USDT
  if (/^[A-Z]{2,6}$/.test(s)) return `${s}USDT`;
  return null;
}

export function isCryptoTicker(input: string): boolean {
  return normalizeBinanceSymbol(input) !== null && /^[A-Z\/\-]+$/i.test(input);
}

export interface CryptoCandle {
  date: string; // YYYY-MM-DD
  close: number;
  volume: number;
  high: number;
  low: number;
}

export async function fetchBinanceKlines(symbol: string, days = 365): Promise<CryptoCandle[]> {
  const cacheKey = `${symbol}|${days}`;
  const hit = cacheGet<CryptoCandle[]>(cacheKey);
  if (hit) return hit;

  // Binance limit max 1000，days <= 1000 我們安全
  const limit = Math.min(days, 1000);
  const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1d&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance ${symbol} HTTP ${res.status}`);
  const raw = (await res.json()) as unknown;
  if (!Array.isArray(raw)) throw new Error('Binance unexpected response');

  const candles: CryptoCandle[] = (raw as BinanceKline[][]).map((row) => {
    const r = row as unknown as [number, string, string, string, string, string];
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

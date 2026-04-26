/**
 * 量化策略：動能排行 + 配對交易
 *
 * 共用 fetchTaiwanStockPrice / fmpHistoricalPrice 抓資料，純函式計算 metrics。
 */

import { fetchTaiwanStockPrice, fetchUSStockPrice, PriceRow } from './finmindService';
import { fmpHistoricalPrice, FmpHistoricalLight } from './fmpService';

// ─────────────────────────────────────────────
// 共用：抓 daily close 序列（自動偵測 TW / US，Date 由舊到新）
// ─────────────────────────────────────────────
interface DailyClose {
  date: string;
  close: number;
}

async function fetchDailyCloses(ticker: string, days: number): Promise<{
  market: 'tw' | 'us' | 'unknown';
  symbol: string;
  rows: DailyClose[];
}> {
  const lower = ticker.toLowerCase();
  const tw = lower.replace(/\.tw$/, '');
  const us = lower.replace(/\.us$/, '');

  if (/^\d{4,6}$/.test(tw)) {
    const rows = await fetchTaiwanStockPrice(tw, days);
    return {
      market: 'tw',
      symbol: tw,
      rows: rows.map((r: PriceRow) => ({ date: r.date, close: r.close })),
    };
  }
  if (/^[a-z\.\-]{1,8}$/.test(us)) {
    try {
      const rows = await fmpHistoricalPrice(us.toUpperCase());
      const cutoff = Date.now() - days * 86400_000;
      const filtered = rows
        .filter((r: FmpHistoricalLight) => new Date(r.date).getTime() >= cutoff)
        .sort((a, b) => (a.date < b.date ? -1 : 1));
      return {
        market: 'us',
        symbol: us.toUpperCase(),
        rows: filtered.map((r) => ({ date: r.date, close: r.price })),
      };
    } catch {
      // fallback to FinMind US dataset
      const rows = await fetchUSStockPrice(us, days);
      return {
        market: 'us',
        symbol: us.toUpperCase(),
        rows: rows.map((r) => ({ date: r.date, close: r.Close })),
      };
    }
  }
  return { market: 'unknown', symbol: ticker, rows: [] };
}

// ─────────────────────────────────────────────
// 動能排行（Momentum Rankings）
// ─────────────────────────────────────────────
export interface MomentumRow {
  ticker: string;
  symbol: string;
  market: 'tw' | 'us' | 'unknown';
  latest_date: string | null;
  latest_close: number | null;
  return_1m: number | null;
  return_3m: number | null;
  return_6m: number | null;
  return_ytd: number | null;
  error?: string;
}

function returnPct(rows: DailyClose[], daysBack: number): number | null {
  if (rows.length === 0) return null;
  const last = rows[rows.length - 1];
  const cutoff = new Date(last.date).getTime() - daysBack * 86400_000;
  // 找第一個 date >= cutoff 的 row
  let baseline: DailyClose | null = null;
  for (const r of rows) {
    if (new Date(r.date).getTime() >= cutoff) {
      baseline = r;
      break;
    }
  }
  if (!baseline || baseline.close <= 0) return null;
  return ((last.close - baseline.close) / baseline.close) * 100;
}

function returnYTD(rows: DailyClose[]): number | null {
  if (rows.length === 0) return null;
  const last = rows[rows.length - 1];
  const yearStart = new Date(last.date).getFullYear() + '-01-01';
  let baseline: DailyClose | null = null;
  for (const r of rows) {
    if (r.date >= yearStart) {
      baseline = r;
      break;
    }
  }
  if (!baseline || baseline.close <= 0) return null;
  return ((last.close - baseline.close) / baseline.close) * 100;
}

export async function computeMomentum(tickers: string[]): Promise<MomentumRow[]> {
  const out = await Promise.all(
    tickers.map(async (ticker) => {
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
          market,
          latest_date: last.date,
          latest_close: last.close,
          return_1m: returnPct(rows, 30),
          return_3m: returnPct(rows, 90),
          return_6m: returnPct(rows, 180),
          return_ytd: returnYTD(rows),
        } as MomentumRow;
      } catch (err) {
        return {
          ticker,
          symbol: ticker,
          market: 'unknown' as const,
          latest_date: null,
          latest_close: null,
          return_1m: null,
          return_3m: null,
          return_6m: null,
          return_ytd: null,
          error: err instanceof Error ? err.message : 'fetch error',
        };
      }
    })
  );
  return out;
}

// ─────────────────────────────────────────────
// 配對交易（Pair Trading）
// ─────────────────────────────────────────────
export interface PairAnalysis {
  ticker_a: string;
  ticker_b: string;
  symbol_a: string;
  symbol_b: string;
  days: number;
  count: number;
  correlation: number | null;
  hedge_ratio: number | null; // β：A_log = α + β * B_log + e
  intercept: number | null;
  spread_mean: number;
  spread_std: number;
  spread_zscore_now: number | null;
  signal: 'long_a_short_b' | 'short_a_long_b' | 'neutral';
  series: { date: string; close_a: number; close_b: number; spread: number; zscore: number }[];
  error?: string;
}

function alignByDate(
  a: DailyClose[],
  b: DailyClose[]
): { dates: string[]; closeA: number[]; closeB: number[] } {
  const mapB = new Map(b.map((r) => [r.date, r.close]));
  const dates: string[] = [];
  const closeA: number[] = [];
  const closeB: number[] = [];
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

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  const v = xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(v);
}

function correlation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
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

function ols(ys: number[], xs: number[]): { intercept: number; slope: number } {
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

export async function computePairAnalysis(
  tickerA: string,
  tickerB: string,
  days = 365
): Promise<PairAnalysis> {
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
  let signal: PairAnalysis['signal'] = 'neutral';
  if (zNow > 2) signal = 'short_a_long_b';
  else if (zNow < -2) signal = 'long_a_short_b';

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

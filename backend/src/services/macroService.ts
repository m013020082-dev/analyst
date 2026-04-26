/**
 * 大盤擇時：抓總經 / 風險指標
 *
 * 資料源：FMP（VIX、^TNX 10Y treasury、^IRX 3M、TAIEX 透過 stooq）
 */

import { fmpQuote } from './fmpService';
import { fetchTaiwanStockPrice } from './finmindService';

export interface MacroIndicator {
  symbol: string;
  label: string;
  value: number | null;
  change_pct: number | null;
  status: 'normal' | 'caution' | 'extreme';
  interpretation: string;
}

export interface MacroSnapshot {
  fetched_at: string;
  indicators: MacroIndicator[];
  yield_curve: {
    spread_10y_3m: number | null;
    inverted: boolean;
    interpretation: string;
  };
  overall_risk: 'low' | 'medium' | 'high';
}

interface FmpQuoteLite {
  price: number | null;
  changePct: number | null;
}

async function fetchFmpQuoteSafe(symbol: string): Promise<FmpQuoteLite> {
  try {
    const q = await fmpQuote(symbol);
    if (!q) return { price: null, changePct: null };
    return { price: q.price ?? null, changePct: q.changePercentage ?? null };
  } catch {
    return { price: null, changePct: null };
  }
}

interface FmpTreasuryRow {
  date: string;
  month3: number;
  year10: number;
  year2: number;
  year30: number;
}

async function fetchFmpTreasury(): Promise<FmpTreasuryRow | null> {
  try {
    const apiKey = process.env.FMP_API_KEY || '';
    if (!apiKey) return null;
    // 取最近 5 天範圍以確保有資料
    const end = new Date();
    const start = new Date(end.getTime() - 7 * 86400_000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const url = `https://financialmodelingprep.com/stable/treasury-rates?from=${fmt(start)}&to=${fmt(end)}&apikey=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = (await res.json()) as FmpTreasuryRow[];
    if (!Array.isArray(arr) || arr.length === 0) return null;
    return arr[0]; // 最新一筆
  } catch {
    return null;
  }
}

// FinMind 台股加權股價指數 = TAIEX；用 stockId='TAIEX' 抓
async function fetchTaiexFromFinMind(): Promise<{ price: number | null; changePct: number | null }> {
  try {
    const rows = await fetchTaiwanStockPrice('TAIEX', 5);
    if (rows.length < 2) return { price: null, changePct: null };
    const last = rows[rows.length - 1];
    const prev = rows[rows.length - 2];
    const change = prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : null;
    return { price: last.close, changePct: change };
  } catch {
    return { price: null, changePct: null };
  }
}

function vixStatus(v: number | null): MacroIndicator['status'] {
  if (v === null) return 'normal';
  if (v > 30) return 'extreme';
  if (v > 20) return 'caution';
  return 'normal';
}

function vixInterpretation(v: number | null): string {
  if (v === null) return '無法取得';
  if (v > 30) return '極度恐慌（>30）— 歷史上常出現抄底機會，但要分批';
  if (v > 20) return '波動偏高（20-30）— 風險提升、留意停損';
  if (v < 12) return '極低波動（<12）— 自滿期；常為轉折先兆';
  return '正常區間（12-20）';
}

export async function getMacroSnapshot(): Promise<MacroSnapshot> {
  // 並行抓
  const [vix, treasury, taiex] = await Promise.all([
    fetchFmpQuoteSafe('^VIX'),
    fetchFmpTreasury(),
    fetchTaiexFromFinMind(),
  ]);

  const tnx10y = treasury?.year10 ?? null;
  const irx3m = treasury?.month3 ?? null;
  const tnx2y = treasury?.year2 ?? null;

  const indicators: MacroIndicator[] = [
    {
      symbol: '^VIX',
      label: 'VIX 恐慌指數',
      value: vix.price,
      change_pct: vix.changePct,
      status: vixStatus(vix.price),
      interpretation: vixInterpretation(vix.price),
    },
    {
      symbol: '10Y',
      label: '美 10Y 公債殖利率',
      value: tnx10y,
      change_pct: null,
      status: tnx10y !== null && tnx10y > 5 ? 'caution' : 'normal',
      interpretation: tnx10y !== null
        ? tnx10y > 5
          ? '高殖利率（>5%） — 對成長股估值壓力大'
          : tnx10y < 3
            ? '低殖利率（<3%） — 寬鬆環境利好成長股'
            : `中性區間（${tnx10y.toFixed(2)}%）`
        : '無法取得',
    },
    {
      symbol: '2Y',
      label: '美 2Y 公債殖利率',
      value: tnx2y,
      change_pct: null,
      status: 'normal',
      interpretation: tnx2y !== null
        ? `中短期，反映 Fed 政策利率預期（${tnx2y.toFixed(2)}%）`
        : '無法取得',
    },
    {
      symbol: '3M',
      label: '美 3M 公債殖利率',
      value: irx3m,
      change_pct: null,
      status: 'normal',
      interpretation: irx3m !== null
        ? `短端，最貼近 Fed Funds Rate（${irx3m.toFixed(2)}%）`
        : '無法取得',
    },
    {
      symbol: 'TAIEX',
      label: '台股加權指數',
      value: taiex.price,
      change_pct: taiex.changePct,
      status: 'normal',
      interpretation: taiex.changePct !== null
        ? `${taiex.changePct > 0 ? '今日上漲' : taiex.changePct < 0 ? '今日下跌' : '持平'} ${taiex.changePct.toFixed(2)}%`
        : '無法取得',
    },
  ];

  // 殖利率曲線（10Y - 3M），倒掛常為衰退先行指標
  let spread: number | null = null;
  let inverted = false;
  let interpretation = '無法取得';
  if (tnx10y !== null && irx3m !== null) {
    spread = tnx10y - irx3m;
    inverted = spread < 0;
    interpretation = inverted
      ? `倒掛（差 ${spread.toFixed(2)}%）— 歷史上 6-18 個月後常見經濟衰退`
      : spread < 0.5
        ? `平坦化（差 ${spread.toFixed(2)}%）— 接近倒掛，需密切關注`
        : `正常（差 +${spread.toFixed(2)}%）— 經濟擴張階段`;
  }

  // 整體風險評估
  let overall: MacroSnapshot['overall_risk'] = 'low';
  const cautionCount = indicators.filter((i) => i.status === 'caution').length;
  const extremeCount = indicators.filter((i) => i.status === 'extreme').length;
  if (extremeCount > 0 || inverted) overall = 'high';
  else if (cautionCount > 0) overall = 'medium';

  return {
    fetched_at: new Date().toISOString(),
    indicators,
    yield_curve: { spread_10y_3m: spread, inverted, interpretation },
    overall_risk: overall,
  };
}

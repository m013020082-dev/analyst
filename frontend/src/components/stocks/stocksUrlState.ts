export type StockSubtab = 'home' | 'industry' | 'screener' | 'watchlist' | 'momentum' | 'discover' | 'macro' | 'earnings' | 'heatmap' | 'opinion' | 'backtest' | 'indicators' | 'pair' | 'targetgap' | 'analyst' | 'ptt' | 'threads';

const VALID_SUBTABS: StockSubtab[] = ['home', 'industry', 'screener', 'watchlist', 'momentum', 'discover', 'macro', 'earnings', 'heatmap', 'opinion', 'backtest', 'indicators', 'pair', 'targetgap', 'analyst', 'ptt', 'threads'];

export interface ParsedHash {
  subtab: StockSubtab | null;
  params: Record<string, string>;
}

export function parseStocksHash(): ParsedHash {
  const raw = window.location.hash.replace(/^#/, '');
  if (!raw.startsWith('stocks/')) return { subtab: null, params: {} };
  const rest = raw.slice('stocks/'.length);
  const [tabPart, queryPart = ''] = rest.split('?');
  const subtab = VALID_SUBTABS.includes(tabPart as StockSubtab) ? (tabPart as StockSubtab) : null;
  const params: Record<string, string> = {};
  if (queryPart) {
    const usp = new URLSearchParams(queryPart);
    usp.forEach((v, k) => {
      params[k] = v;
    });
  }
  return { subtab, params };
}

export function writeStocksHash(subtab: StockSubtab, params: Record<string, string | number | undefined> = {}) {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '' || v === null) continue;
    usp.set(k, String(v));
  }
  const query = usp.toString();
  const hash = `#stocks/${subtab}${query ? `?${query}` : ''}`;
  if (window.location.hash === hash) return;
  try {
    history.replaceState(history.state, '', hash);
  } catch {
    window.location.hash = hash;
  }
}

export function buildShareUrl(subtab: StockSubtab, params: Record<string, string | number | undefined>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '' || v === null) continue;
    usp.set(k, String(v));
  }
  const query = usp.toString();
  const hash = `stocks/${subtab}${query ? `?${query}` : ''}`;
  const { protocol, host, pathname } = window.location;
  return `${protocol}//${host}${pathname}#${hash}`;
}

export async function copyShareUrl(subtab: StockSubtab, params: Record<string, string | number | undefined>): Promise<boolean> {
  const url = buildShareUrl(subtab, params);
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}

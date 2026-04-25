import { useCallback, useEffect, useState } from 'react';

export type WatchlistSource = 'manual' | 'opinion' | 'screener' | 'industry';

export interface WatchlistEntry {
  id: string;
  ticker: string;
  company: string;
  addedAt: number;
  source: WatchlistSource;
  note?: string;
}

const KEY = 'stock_watchlist';
const MAX = 100;

function read(): WatchlistEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(entries: WatchlistEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* ignore */
  }
}

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function dedupKey(ticker: string, company: string) {
  return `${ticker.trim().toLowerCase()}|${company.trim().toLowerCase()}`;
}

export function useWatchlist() {
  const [entries, setEntries] = useState<WatchlistEntry[]>([]);

  useEffect(() => {
    setEntries(read());
  }, []);

  const add = useCallback(
    (entry: Omit<WatchlistEntry, 'id' | 'addedAt'>): WatchlistEntry | null => {
      const ticker = entry.ticker.trim();
      const company = entry.company.trim();
      if (!ticker && !company) return null;
      let added: WatchlistEntry | null = null;
      setEntries((prev) => {
        const exists = prev.some(
          (e) => dedupKey(e.ticker, e.company) === dedupKey(ticker, company)
        );
        if (exists) return prev;
        added = {
          id: makeId(),
          ticker,
          company,
          addedAt: Date.now(),
          source: entry.source,
          note: entry.note?.trim() || undefined,
        };
        const next = [added, ...prev].slice(0, MAX);
        write(next);
        return next;
      });
      return added;
    },
    []
  );

  const remove = useCallback((id: string) => {
    setEntries((prev) => {
      const next = prev.filter((e) => e.id !== id);
      write(next);
      return next;
    });
  }, []);

  const removeMany = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    setEntries((prev) => {
      const next = prev.filter((e) => !idSet.has(e.id));
      write(next);
      return next;
    });
  }, []);

  const updateNote = useCallback((id: string, note: string) => {
    setEntries((prev) => {
      const next = prev.map((e) =>
        e.id === id ? { ...e, note: note.trim() || undefined } : e
      );
      write(next);
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setEntries([]);
    write([]);
  }, []);

  const has = useCallback(
    (ticker: string, company: string) => {
      const k = dedupKey(ticker, company);
      return entries.some((e) => dedupKey(e.ticker, e.company) === k);
    },
    [entries]
  );

  const importEntries = useCallback(
    (incoming: unknown, mode: 'merge' | 'replace'): { imported: number; skipped: number; error?: string } => {
      if (!Array.isArray(incoming)) {
        return { imported: 0, skipped: 0, error: '匯入內容必須是 JSON 陣列' };
      }
      const valid: WatchlistEntry[] = [];
      for (const item of incoming) {
        if (!item || typeof item !== 'object') continue;
        const o = item as Record<string, unknown>;
        const ticker = typeof o.ticker === 'string' ? o.ticker : '';
        const company = typeof o.company === 'string' ? o.company : '';
        if (!ticker.trim() && !company.trim()) continue;
        valid.push({
          id: typeof o.id === 'string' ? o.id : makeId(),
          ticker: ticker.trim(),
          company: company.trim() || ticker.trim(),
          addedAt: typeof o.addedAt === 'number' ? o.addedAt : Date.now(),
          source: (typeof o.source === 'string' &&
            (o.source === 'manual' || o.source === 'opinion' || o.source === 'screener' || o.source === 'industry')
            ? o.source
            : 'manual') as WatchlistSource,
          note: typeof o.note === 'string' && o.note.trim() ? o.note.trim() : undefined,
        });
      }
      if (valid.length === 0) {
        return { imported: 0, skipped: 0, error: '找不到任何有效的自選股條目' };
      }
      let imported = 0;
      let skipped = 0;
      setEntries((prev) => {
        let next: WatchlistEntry[];
        if (mode === 'replace') {
          next = valid.slice(0, MAX);
          imported = next.length;
          skipped = valid.length - imported;
        } else {
          const seen = new Set(prev.map((e) => dedupKey(e.ticker, e.company)));
          const additions: WatchlistEntry[] = [];
          for (const v of valid) {
            const k = dedupKey(v.ticker, v.company);
            if (seen.has(k)) {
              skipped++;
              continue;
            }
            seen.add(k);
            additions.push(v);
          }
          next = [...additions, ...prev].slice(0, MAX);
          imported = additions.length;
        }
        write(next);
        return next;
      });
      return { imported, skipped };
    },
    []
  );

  return { entries, add, remove, removeMany, updateNote, clear, has, importEntries };
}

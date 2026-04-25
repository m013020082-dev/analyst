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

  return { entries, add, remove, updateNote, clear, has };
}

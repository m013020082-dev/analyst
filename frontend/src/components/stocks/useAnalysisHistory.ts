import { useCallback, useEffect, useState } from 'react';

export interface HistoryEntry<T> {
  id: string;
  timestamp: number;
  label: string;
  result: T;
  note?: string;
}

interface Options<T> {
  key: string;
  makeLabel: (result: T) => string;
  max?: number;
}

function readHistory<T>(key: string): HistoryEntry<T>[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeHistory<T>(key: string, entries: HistoryEntry<T>[]) {
  try {
    localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // quota exceeded — drop oldest half and retry once
    try {
      localStorage.setItem(key, JSON.stringify(entries.slice(0, Math.floor(entries.length / 2))));
    } catch {
      // give up silently
    }
  }
}

export function useAnalysisHistory<T>({ key, makeLabel, max = 20 }: Options<T>) {
  const [history, setHistory] = useState<HistoryEntry<T>[]>([]);

  useEffect(() => {
    setHistory(readHistory<T>(key));
  }, [key]);

  const save = useCallback(
    (result: T) => {
      const entry: HistoryEntry<T> = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: Date.now(),
        label: makeLabel(result),
        result,
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, max);
        writeHistory(key, next);
        return next;
      });
    },
    [key, makeLabel, max]
  );

  const remove = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const next = prev.filter((e) => e.id !== id);
        writeHistory(key, next);
        return next;
      });
    },
    [key]
  );

  const clear = useCallback(() => {
    setHistory([]);
    writeHistory(key, []);
  }, [key]);

  const updateNote = useCallback(
    (id: string, note: string) => {
      setHistory((prev) => {
        const next = prev.map((e) => (e.id === id ? { ...e, note: note.trim() || undefined } : e));
        writeHistory(key, next);
        return next;
      });
    },
    [key]
  );

  return { history, save, remove, clear, updateNote };
}

export function formatHistoryTime(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return `今天 ${hh}:${mm}`;
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mo}/${dd} ${hh}:${mm}`;
}

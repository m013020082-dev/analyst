import { useState, useRef, useEffect } from 'react';
import { History, ChevronDown, Trash2, X } from 'lucide-react';
import clsx from 'clsx';
import { HistoryEntry, formatHistoryTime } from './useAnalysisHistory';

interface Props<T> {
  history: HistoryEntry<T>[];
  onRestore: (entry: HistoryEntry<T>) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  accentClass?: string;
}

export function HistoryDropdown<T>({ history, onRestore, onRemove, onClear, accentClass = 'text-indigo-400' }: Props<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-gray-200 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
      >
        <History className="w-3 h-3" />
        歷史
        {history.length > 0 && (
          <span className={clsx('px-1.5 py-0.5 rounded bg-gray-900 text-[10px] font-mono', accentClass)}>
            {history.length}
          </span>
        )}
        <ChevronDown className={clsx('w-3 h-3 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-1 w-72 bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-30 overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-800 flex items-center justify-between text-xs">
            <span className="text-gray-400">分析歷史（本機儲存）</span>
            {history.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('確定清空所有歷史紀錄？')) onClear();
                }}
                className="text-gray-500 hover:text-rose-400 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                清空
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {history.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-gray-600">尚無紀錄</div>
            ) : (
              history.map((entry) => (
                <div
                  key={entry.id}
                  className="group px-3 py-2 border-b border-gray-800 last:border-b-0 hover:bg-gray-800/50 flex items-start gap-2"
                >
                  <button
                    onClick={() => {
                      onRestore(entry);
                      setOpen(false);
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className={clsx('text-xs font-medium truncate', accentClass)}>{entry.label}</div>
                    <div className="text-[10px] text-gray-500 mt-0.5">{formatHistoryTime(entry.timestamp)}</div>
                  </button>
                  <button
                    onClick={() => onRemove(entry.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-gray-500 hover:text-rose-400 transition-opacity flex-shrink-0"
                    title="刪除這筆"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

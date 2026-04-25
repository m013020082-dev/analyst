import { useState, useRef, useEffect } from 'react';
import { History, ChevronDown, Trash2, X, StickyNote, Check } from 'lucide-react';
import clsx from 'clsx';
import { HistoryEntry, formatHistoryTime } from './useAnalysisHistory';

interface Props<T> {
  history: HistoryEntry<T>[];
  onRestore: (entry: HistoryEntry<T>) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onUpdateNote?: (id: string, note: string) => void;
  accentClass?: string;
}

export function HistoryDropdown<T>({
  history,
  onRestore,
  onRemove,
  onClear,
  onUpdateNote,
  accentClass = 'text-indigo-400',
}: Props<T>) {
  const [open, setOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setEditingNoteId(null);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const startEdit = (entry: HistoryEntry<T>) => {
    setEditingNoteId(entry.id);
    setNoteDraft(entry.note || '');
  };

  const commitEdit = () => {
    if (editingNoteId && onUpdateNote) {
      onUpdateNote(editingNoteId, noteDraft);
    }
    setEditingNoteId(null);
    setNoteDraft('');
  };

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
        <div className="absolute top-full right-0 mt-1 w-80 bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-30 overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-800 flex items-center justify-between text-xs">
            <span className="text-gray-400">分析歷史（本機儲存）</span>
            {history.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('確定清空所有歷史紀錄？此動作無法還原。')) onClear();
                }}
                className="text-gray-500 hover:text-rose-400 flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                清空
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {history.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-gray-600">尚無紀錄</div>
            ) : (
              history.map((entry) => {
                const isEditing = editingNoteId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="group px-3 py-2 border-b border-gray-800 last:border-b-0 hover:bg-gray-800/30"
                  >
                    <div className="flex items-start gap-2">
                      <button
                        onClick={() => {
                          onRestore(entry);
                          setOpen(false);
                          setEditingNoteId(null);
                        }}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className={clsx('text-xs font-medium truncate', accentClass)}>{entry.label}</div>
                        <div className="text-[10px] text-gray-500 mt-0.5">{formatHistoryTime(entry.timestamp)}</div>
                      </button>
                      {onUpdateNote && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            isEditing ? commitEdit() : startEdit(entry);
                          }}
                          className={clsx(
                            'p-1 transition-colors flex-shrink-0',
                            entry.note
                              ? 'text-amber-400 hover:text-amber-300'
                              : 'text-gray-600 hover:text-gray-300 opacity-0 group-hover:opacity-100'
                          )}
                          title={isEditing ? '儲存筆記' : entry.note ? '編輯筆記' : '加上筆記'}
                        >
                          {isEditing ? <Check className="w-3 h-3" /> : <StickyNote className="w-3 h-3" />}
                        </button>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemove(entry.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 text-gray-500 hover:text-rose-400 transition-opacity flex-shrink-0"
                        title="刪除這筆"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    {isEditing ? (
                      <textarea
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        onBlur={commitEdit}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) commitEdit();
                          if (e.key === 'Escape') {
                            setEditingNoteId(null);
                            setNoteDraft('');
                          }
                        }}
                        autoFocus
                        rows={3}
                        placeholder="寫下你的研究觀察、決策理由、後續追蹤項目..."
                        className="mt-1.5 w-full px-2 py-1 bg-gray-950 border border-gray-700 rounded text-[11px] text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500 resize-y"
                      />
                    ) : entry.note ? (
                      <div className="mt-1 px-2 py-1 bg-amber-900/10 border-l-2 border-amber-700 text-[11px] text-amber-100 whitespace-pre-wrap break-words">
                        {entry.note}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

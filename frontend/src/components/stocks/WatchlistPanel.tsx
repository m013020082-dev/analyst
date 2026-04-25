import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Star, Plus, Trash2, X, Brain, BarChart3, StickyNote, Check, Download, Upload, Search, ArrowUpDown,
  CheckSquare, Square,
} from 'lucide-react';
import clsx from 'clsx';
import { useWatchlist, WatchlistEntry, WatchlistSource } from './useWatchlist';
import { formatHistoryTime } from './useAnalysisHistory';

type SortKey = 'newest' | 'oldest' | 'ticker_asc' | 'company_asc' | 'source';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'newest', label: '最新加入' },
  { value: 'oldest', label: '最舊加入' },
  { value: 'ticker_asc', label: 'Ticker A→Z' },
  { value: 'company_asc', label: '公司 A→Z' },
  { value: 'source', label: '來源' },
];

const VIEW_KEY = 'stock_watchlist_view';

function readView(): SortKey {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (raw === 'newest' || raw === 'oldest' || raw === 'ticker_asc' || raw === 'company_asc' || raw === 'source') {
      return raw;
    }
  } catch {
    /* ignore */
  }
  return 'newest';
}

function writeView(v: SortKey) {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    /* ignore */
  }
}

const SOURCE_LABEL: Record<WatchlistSource, { text: string; color: string }> = {
  manual: { text: '手動', color: 'text-gray-400 bg-gray-800 border-gray-700' },
  opinion: { text: '個股觀點', color: 'text-purple-300 bg-purple-900/30 border-purple-800' },
  screener: { text: '篩選', color: 'text-emerald-300 bg-emerald-900/30 border-emerald-800' },
  industry: { text: '產業', color: 'text-indigo-300 bg-indigo-900/30 border-indigo-800' },
};

interface Props {
  onSendToOpinion: (company: string) => void;
  onSendToIndicators: (ticker: string) => void;
}

export function WatchlistPanel({ onSendToOpinion, onSendToIndicators }: Props) {
  const { entries, add, remove, removeMany, updateNote, clear, importEntries } = useWatchlist();
  const [ticker, setTicker] = useState('');
  const [company, setCompany] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [ioMessage, setIoMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>(() => readView());
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    writeView(sortKey);
  }, [sortKey]);

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    let filtered = entries;
    if (q) {
      filtered = entries.filter(
        (e) =>
          e.ticker.toLowerCase().includes(q) ||
          e.company.toLowerCase().includes(q) ||
          (e.note || '').toLowerCase().includes(q)
      );
    }
    const sorted = [...filtered];
    switch (sortKey) {
      case 'newest':
        sorted.sort((a, b) => b.addedAt - a.addedAt);
        break;
      case 'oldest':
        sorted.sort((a, b) => a.addedAt - b.addedAt);
        break;
      case 'ticker_asc':
        sorted.sort((a, b) => a.ticker.localeCompare(b.ticker) || a.company.localeCompare(b.company));
        break;
      case 'company_asc':
        sorted.sort((a, b) => a.company.localeCompare(b.company) || a.ticker.localeCompare(b.ticker));
        break;
      case 'source':
        sorted.sort((a, b) => a.source.localeCompare(b.source) || b.addedAt - a.addedAt);
        break;
    }
    return sorted;
  }, [entries, query, sortKey]);

  const isFiltered = query.trim().length > 0;

  const toggleSelectMode = () => {
    setSelectMode((v) => !v);
    setSelectedIds(new Set());
  };

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected = visibleEntries.length > 0 && visibleEntries.every((e) => selectedIds.has(e.id));

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const e of visibleEntries) next.add(e.id);
      return next;
    });
  };

  const deselectAll = () => setSelectedIds(new Set());

  const deleteSelected = () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`刪除 ${selectedIds.size} 筆選取的自選股？此動作無法還原。`)) return;
    removeMany(Array.from(selectedIds));
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const handleExport = () => {
    if (entries.length === 0) {
      setIoMessage({ kind: 'err', text: '名單為空，無資料可匯出' });
      return;
    }
    const blob = new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `stock-watchlist-${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setIoMessage({ kind: 'ok', text: `已匯出 ${entries.length} 筆` });
  };

  const handleFilePicked = async (file: File) => {
    setIoMessage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        setIoMessage({ kind: 'err', text: 'JSON 格式錯誤：必須是陣列' });
        return;
      }
      let mode: 'merge' | 'replace' = 'merge';
      if (entries.length > 0) {
        const choice = confirm(
          `偵測到目前已有 ${entries.length} 筆自選股，匯入檔案有 ${parsed.length} 筆。\n\n` +
            `確定 = 取代（清空現有 → 寫入匯入內容）\n` +
            `取消 = 合併（去重後新增不重複的條目）`
        );
        mode = choice ? 'replace' : 'merge';
      }
      const result = importEntries(parsed, mode);
      if (result.error) {
        setIoMessage({ kind: 'err', text: result.error });
      } else {
        setIoMessage({
          kind: 'ok',
          text: `已${mode === 'replace' ? '取代' : '合併'}：新增 ${result.imported} 筆${result.skipped > 0 ? `（略過 ${result.skipped} 筆重複）` : ''}`,
        });
      }
    } catch (err) {
      setIoMessage({ kind: 'err', text: err instanceof Error ? `JSON 解析失敗：${err.message}` : 'JSON 解析失敗' });
    }
  };

  const handleAdd = () => {
    const result = add({
      ticker: ticker,
      company: company || ticker,
      source: 'manual',
    });
    if (result) {
      setTicker('');
      setCompany('');
    } else if (ticker || company) {
      // already exists or empty
    }
  };

  const startEdit = (entry: WatchlistEntry) => {
    setEditingNoteId(entry.id);
    setNoteDraft(entry.note || '');
  };

  const commitEdit = () => {
    if (editingNoteId) {
      updateNote(editingNoteId, noteDraft);
    }
    setEditingNoteId(null);
    setNoteDraft('');
  };

  return (
    <div className="space-y-4">
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
            <Star className="w-4 h-4 text-yellow-400" />
            自選股名單
            {entries.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-gray-800 text-[10px] font-mono text-yellow-400">
                {entries.length}
              </span>
            )}
          </h2>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={toggleSelectMode}
              disabled={entries.length === 0}
              className={clsx(
                'flex items-center gap-1 px-2.5 py-1 text-xs rounded border transition-colors',
                selectMode
                  ? 'text-yellow-200 bg-yellow-900/30 border-yellow-700 hover:bg-yellow-900/50'
                  : 'text-gray-400 hover:text-yellow-300 bg-gray-800 hover:bg-gray-700 border-gray-700',
                'disabled:opacity-40 disabled:cursor-not-allowed'
              )}
              title={selectMode ? '退出選取模式' : '進入選取模式（批次刪除）'}
            >
              <CheckSquare className="w-3 h-3" />
              {selectMode ? '取消選取' : '選取'}
            </button>
            <button
              onClick={handleExport}
              className="flex items-center gap-1 px-2.5 py-1 text-xs text-gray-400 hover:text-yellow-300 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
              title="匯出為 JSON 檔"
            >
              <Download className="w-3 h-3" />
              匯出
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1 text-xs text-gray-400 hover:text-yellow-300 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
              title="從 JSON 檔匯入"
            >
              <Upload className="w-3 h-3" />
              匯入
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFilePicked(f);
                e.target.value = '';
              }}
            />
            {entries.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('確定清空所有自選股？此動作無法還原。')) clear();
                }}
                className="flex items-center gap-1 px-2.5 py-1 text-xs text-gray-500 hover:text-rose-400 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
              >
                <Trash2 className="w-3 h-3" />
                清空
              </button>
            )}
          </div>
        </div>

        {ioMessage && (
          <div
            className={clsx(
              'mt-3 px-3 py-2 text-xs rounded border',
              ioMessage.kind === 'ok'
                ? 'bg-emerald-900/20 border-emerald-800 text-emerald-300'
                : 'bg-rose-900/20 border-rose-800 text-rose-300'
            )}
          >
            {ioMessage.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input
            value={ticker}
            onChange={(e) => setTicker(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="代碼（aapl.us / 2330）"
            className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-yellow-500"
          />
          <input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="公司名稱（選填）"
            className="px-3 py-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200 placeholder-gray-600 focus:outline-none focus:border-yellow-500"
          />
          <button
            onClick={handleAdd}
            disabled={!ticker.trim() && !company.trim()}
            className="px-4 py-2 bg-yellow-700 hover:bg-yellow-600 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-sm font-medium rounded flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            加入自選
          </button>
        </div>
        <div className="mt-2 text-[11px] text-gray-500">
          代碼會送到「技術指標」抓 CSV，公司名稱會送到「個股觀點」做 AI 分析。
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-center">
          <Star className="w-10 h-10 mx-auto mb-3 text-gray-700" />
          <div className="text-sm text-gray-500 mb-1">尚未加入任何自選股</div>
          <div className="text-xs text-gray-600 mb-4">快速加入熱門代碼，或從「個股觀點」「篩選」結果加入</div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-w-2xl mx-auto">
            {[
              { ticker: 'aapl.us', label: 'AAPL', company: 'Apple' },
              { ticker: 'msft.us', label: 'MSFT', company: 'Microsoft' },
              { ticker: 'nvda.us', label: 'NVDA', company: 'Nvidia' },
              { ticker: 'tsm.us', label: 'TSM', company: 'TSMC' },
              { ticker: '2330', label: '2330', company: '台積電' },
              { ticker: '0700.hk', label: '0700.hk', company: '騰訊' },
            ].map((s) => (
              <button
                key={s.ticker}
                onClick={() => add({ ticker: s.ticker, company: s.company, source: 'manual' })}
                className="flex items-center justify-center gap-1 px-2.5 py-2 text-xs text-gray-300 bg-gray-800 hover:bg-yellow-900/20 hover:text-yellow-300 hover:border-yellow-800 border border-gray-700 rounded transition-colors"
              >
                <Plus className="w-3 h-3 opacity-60" />
                <span className="font-mono">{s.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜尋 ticker / 公司 / 筆記..."
                className="w-full pl-8 pr-8 py-1.5 bg-gray-900 border border-gray-700 rounded text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:border-yellow-600"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                  title="清除搜尋"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs">
              <ArrowUpDown className="w-3 h-3 text-gray-500" />
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="px-2 py-1 bg-gray-900 border border-gray-700 rounded text-xs text-gray-300 focus:outline-none focus:border-yellow-600"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-[11px] text-gray-500 ml-auto">
              {isFiltered ? `${visibleEntries.length} / ${entries.length} 筆` : `${entries.length} 筆`}
            </div>
          </div>

          {selectMode && (
            <div className="flex items-center gap-2 px-3 py-2 bg-yellow-900/10 border border-yellow-900 rounded text-xs">
              <span className="text-yellow-200">已選取 {selectedIds.size} 筆</span>
              <button
                onClick={allVisibleSelected ? deselectAll : selectAllVisible}
                className="text-yellow-300 hover:text-yellow-200 underline underline-offset-2"
              >
                {allVisibleSelected ? '取消全選' : `全選${isFiltered ? '（可見）' : ''}`}
              </button>
              {selectedIds.size > 0 && (
                <button
                  onClick={deleteSelected}
                  className="ml-auto flex items-center gap-1 px-2.5 py-1 text-xs text-rose-200 bg-rose-900/30 hover:bg-rose-900/50 rounded border border-rose-800"
                >
                  <Trash2 className="w-3 h-3" />
                  刪除選取（{selectedIds.size}）
                </button>
              )}
            </div>
          )}

          {visibleEntries.length === 0 ? (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-center text-xs text-gray-500">
              沒有符合「{query}」的條目。
              <button
                onClick={() => setQuery('')}
                className="ml-2 text-yellow-400 hover:text-yellow-300 underline underline-offset-2"
              >
                清除搜尋
              </button>
            </div>
          ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
          {visibleEntries.map((entry, idx) => {
            const sLabel = SOURCE_LABEL[entry.source] || SOURCE_LABEL.manual;
            const isEditing = editingNoteId === entry.id;
            const isSelected = selectedIds.has(entry.id);
            return (
              <div
                key={entry.id}
                onClick={selectMode ? () => toggleId(entry.id) : undefined}
                className={clsx(
                  'group px-4 py-3 hover:bg-gray-800/40',
                  idx > 0 && 'border-t border-gray-800',
                  selectMode && 'cursor-pointer',
                  selectMode && isSelected && 'bg-yellow-900/15 hover:bg-yellow-900/20'
                )}
              >
                <div className="flex items-start gap-3">
                  {selectMode && (
                    <div className="pt-0.5 flex-shrink-0 text-yellow-400">
                      {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-gray-600" />}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      {entry.ticker && (
                        <span className="font-mono text-sm text-yellow-300">{entry.ticker}</span>
                      )}
                      <span className="text-sm text-gray-200 truncate">{entry.company}</span>
                      <span className={clsx('text-[10px] px-1.5 py-0.5 rounded border', sLabel.color)}>
                        {sLabel.text}
                      </span>
                      <span className="text-[10px] text-gray-600 ml-auto">
                        {formatHistoryTime(entry.addedAt)}
                      </span>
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
                        rows={2}
                        placeholder="筆記、追蹤要點..."
                        className="mt-2 w-full px-2 py-1 bg-gray-950 border border-gray-700 rounded text-[11px] text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500 resize-y"
                      />
                    ) : entry.note ? (
                      <div className="mt-1.5 px-2 py-1 bg-amber-900/10 border-l-2 border-amber-700 text-[11px] text-amber-100 whitespace-pre-wrap break-words">
                        {entry.note}
                      </div>
                    ) : null}
                  </div>
                </div>

                {!selectMode && (
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() => onSendToOpinion(entry.company)}
                    disabled={!entry.company}
                    className="flex items-center gap-1 px-2 py-0.5 text-[11px] text-purple-300 hover:text-purple-200 bg-purple-900/20 hover:bg-purple-900/40 rounded border border-purple-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    title="送到個股觀點 panel"
                  >
                    <Brain className="w-3 h-3" />
                    個股觀點
                  </button>
                  <button
                    onClick={() => onSendToIndicators(entry.ticker)}
                    disabled={!entry.ticker}
                    className="flex items-center gap-1 px-2 py-0.5 text-[11px] text-cyan-300 hover:text-cyan-200 bg-cyan-900/20 hover:bg-cyan-900/40 rounded border border-cyan-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    title="送到技術指標 panel 自動抓 CSV"
                  >
                    <BarChart3 className="w-3 h-3" />
                    技術指標
                  </button>
                  <button
                    onClick={() => (isEditing ? commitEdit() : startEdit(entry))}
                    className={clsx(
                      'flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border transition-colors',
                      entry.note
                        ? 'text-amber-300 hover:text-amber-200 bg-amber-900/20 hover:bg-amber-900/40 border-amber-900'
                        : 'text-gray-400 hover:text-gray-200 bg-gray-800 hover:bg-gray-700 border-gray-700'
                    )}
                  >
                    {isEditing ? <Check className="w-3 h-3" /> : <StickyNote className="w-3 h-3" />}
                    {isEditing ? '儲存' : entry.note ? '編輯筆記' : '加筆記'}
                  </button>
                  <button
                    onClick={() => remove(entry.id)}
                    className="ml-auto p-1 text-gray-500 hover:text-rose-400 transition-colors"
                    title="從自選股移除"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
                )}
              </div>
            );
          })}
        </div>
          )}
        </>
      )}
    </div>
  );
}

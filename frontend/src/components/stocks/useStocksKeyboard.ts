import { useEffect } from 'react';
import { StockSubtab } from './stocksUrlState';

export interface ShortcutHandlers {
  onSwitchTab: (tab: StockSubtab) => void;
  onToggleHelp: () => void;
  onCloseHelp: () => void;
  enabled?: boolean;
}

const TAB_BY_DIGIT: Record<string, StockSubtab> = {
  '1': 'industry',
  '2': 'screener',
  '3': 'watchlist',
  '4': 'momentum',
  '5': 'opinion',
  '6': 'pair',
  '7': 'backtest',
  '8': 'indicators',
};

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return false;
}

export function useStocksKeyboard({ onSwitchTab, onToggleHelp, onCloseHelp, enabled = true }: ShortcutHandlers) {
  useEffect(() => {
    if (!enabled) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseHelp();
        return;
      }
      if (isTypingTarget(e.target)) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
        const tab = TAB_BY_DIGIT[e.key];
        if (tab) {
          e.preventDefault();
          onSwitchTab(tab);
          return;
        }
      }
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        onToggleHelp();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, onSwitchTab, onToggleHelp, onCloseHelp]);
}

export const SHORTCUT_LIST: { keys: string[]; label: string }[] = [
  { keys: ['Ctrl/⌘', '1'], label: '產業趨勢' },
  { keys: ['Ctrl/⌘', '2'], label: '研究候選名單' },
  { keys: ['Ctrl/⌘', '3'], label: '自選股' },
  { keys: ['Ctrl/⌘', '4'], label: '動能排行' },
  { keys: ['Ctrl/⌘', '5'], label: '個股觀點（進階）' },
  { keys: ['Ctrl/⌘', '6'], label: '配對交易（進階）' },
  { keys: ['Ctrl/⌘', '7'], label: '策略回測（進階）' },
  { keys: ['Ctrl/⌘', '8'], label: '技術指標（進階）' },
  { keys: ['?'], label: '顯示 / 隱藏快捷鍵說明' },
  { keys: ['Esc'], label: '關閉說明 overlay' },
];

import { Keyboard, X } from 'lucide-react';
import { SHORTCUT_LIST } from './useStocksKeyboard';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsOverlay({ open, onClose }: Props) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-gray-900 border border-gray-700 rounded-lg shadow-2xl max-w-md w-full"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
          <div className="flex items-center gap-2 text-gray-200 text-sm font-semibold">
            <Keyboard className="w-4 h-4 text-indigo-400" />
            鍵盤快捷鍵
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-500 hover:text-gray-300 transition-colors"
            title="關閉 (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-1.5">
          {SHORTCUT_LIST.map((s, i) => (
            <div key={i} className="flex items-center justify-between text-xs py-1">
              <span className="text-gray-300">{s.label}</span>
              <div className="flex items-center gap-1">
                {s.keys.map((k, j) => (
                  <kbd
                    key={j}
                    className="px-1.5 py-0.5 bg-gray-800 border border-gray-700 rounded text-[11px] font-mono text-gray-300"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-2.5 border-t border-gray-800 text-[11px] text-gray-500">
          當焦點在輸入框時，數字快捷鍵會被忽略，避免打斷輸入。
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Info, ChevronDown, ChevronUp, X } from 'lucide-react';

const KEY = 'stock_disclaimer_collapsed';

const BOUNDARIES = [
  '不給目標價',
  '不點名買賣',
  '不保證報酬',
  '不取代財報查證',
  '不預測市場走勢',
];

export function StockDisclaimerBanner() {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggle = () => {
    setCollapsed((v) => {
      const next = !v;
      try {
        localStorage.setItem(KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
      <button
        onClick={toggle}
        className="w-full flex items-center gap-2 px-3 py-2 text-gray-300 hover:bg-gray-800/40 transition-colors"
      >
        <Info className="w-3.5 h-3.5 flex-shrink-0 text-gray-500" />
        <span className="text-xs font-semibold flex-1 text-left">AI 觀點 — 工具邊界</span>
        <div className="hidden md:flex items-center gap-1.5 flex-wrap mr-2">
          {BOUNDARIES.map((b) => (
            <span
              key={b}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-rose-300 bg-rose-900/20 border border-rose-900/50 rounded"
            >
              <X className="w-2.5 h-2.5" />
              {b}
            </span>
          ))}
        </div>
        {collapsed ? (
          <ChevronDown className="w-4 h-4 flex-shrink-0 text-gray-500" />
        ) : (
          <ChevronUp className="w-4 h-4 flex-shrink-0 text-gray-500" />
        )}
      </button>

      {!collapsed && (
        <div className="px-3 pb-3 pt-1 text-xs text-gray-400 leading-relaxed border-t border-gray-800/60 space-y-2">
          <div className="flex flex-wrap gap-1.5 md:hidden pt-1">
            {BOUNDARIES.map((b) => (
              <span
                key={b}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] text-rose-300 bg-rose-900/20 border border-rose-900/50 rounded"
              >
                <X className="w-2.5 h-2.5" />
                {b}
              </span>
            ))}
          </div>
          <p className="pt-1">
            這個工具會給<strong className="text-gray-200">明確的方向性觀點</strong>（看多/看空/中性）、估值區間與選股邏輯。
            上面那 5 條是 AI <strong className="text-rose-300">做不到的事</strong>，請使用者自行：
          </p>
          <ul className="ml-4 list-disc space-y-0.5 text-[11px]">
            <li>具體價位 / 進出場點 — 自行依即時行情判斷</li>
            <li>買賣決策 — 工具是研究輔助，不替你下單</li>
            <li>報酬保證 — 市場上不存在這種事</li>
            <li>最新財報 / 即時股價 — AI 訓練資料有截止日，請查官方公告</li>
            <li>市場走勢預測 — AI 不會預測，技術指標只是歷史變換</li>
          </ul>
        </div>
      )}
    </div>
  );
}

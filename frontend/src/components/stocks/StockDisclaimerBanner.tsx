import { useState } from 'react';
import { Info, ChevronDown, ChevronUp } from 'lucide-react';

const KEY = 'stock_disclaimer_collapsed';

interface Limit {
  feature: string;
  caveat: string;
}

const LIMITS: Limit[] = [
  { feature: '目標價', caveat: 'AI 估的，依據是它記得的 EPS / 倍數，數字可能過時' },
  { feature: '買賣評等', caveat: 'AI 的方向性意見，不是研究報告等級的買賣訊號' },
  { feature: '報酬情境', caveat: '情境推算，不是保證；極端事件不在分布裡' },
  { feature: '財報摘要', caveat: 'AI 訓練截止前的記憶值，最新數字請查官方公告' },
  { feature: '走勢方向', caveat: '基於催化劑邏輯，不是價格預測；事件型風險難以量化' },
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
        <Info className="w-3.5 h-3.5 flex-shrink-0 text-amber-400" />
        <span className="text-xs font-semibold flex-1 text-left">
          AI 會給目標價 / 買賣評等 / 報酬情境 / 財報摘要 / 走勢方向 — 但你需要知道每個的可信度
        </span>
        {collapsed ? (
          <ChevronDown className="w-4 h-4 flex-shrink-0 text-gray-500" />
        ) : (
          <ChevronUp className="w-4 h-4 flex-shrink-0 text-gray-500" />
        )}
      </button>

      {!collapsed && (
        <div className="px-3 pb-3 pt-2 border-t border-gray-800/60 space-y-1.5">
          {LIMITS.map((l) => (
            <div key={l.feature} className="flex items-start gap-2 text-[11px]">
              <span className="px-1.5 py-0.5 bg-amber-900/30 text-amber-300 border border-amber-900 rounded font-mono flex-shrink-0">
                {l.feature}
              </span>
              <span className="text-gray-400 leading-relaxed">{l.caveat}</span>
            </div>
          ))}
          <div className="pt-1 text-[11px] text-gray-500 leading-relaxed">
            AI 不能取代你查財報、不能保證報酬。把它當「先快速形成假設，再去查證」的入口。
          </div>
        </div>
      )}
    </div>
  );
}

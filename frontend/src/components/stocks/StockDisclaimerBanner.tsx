import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, ShieldCheck, BookOpen, UserCheck } from 'lucide-react';

const KEY = 'stock_disclaimer_collapsed';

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
    <div className="bg-amber-900/15 border border-amber-800/70 rounded-lg overflow-hidden">
      <button
        onClick={toggle}
        className="w-full flex items-center gap-2 px-4 py-2.5 text-amber-200 hover:bg-amber-900/20 transition-colors"
      >
        <AlertTriangle className="w-4 h-4 flex-shrink-0" />
        <span className="text-xs font-semibold flex-1 text-left">
          研究輔助工具 · 不構成投資建議
        </span>
        {collapsed ? (
          <ChevronDown className="w-4 h-4 flex-shrink-0 text-amber-400" />
        ) : (
          <ChevronUp className="w-4 h-4 flex-shrink-0 text-amber-400" />
        )}
      </button>

      {!collapsed && (
        <div className="px-4 pb-3 text-xs text-amber-100/90 leading-relaxed space-y-2 border-t border-amber-900/50">
          <p className="pt-2">
            本工具產出之內容為<strong className="text-amber-200">公開資訊整理與研究框架</strong>，定位為學習與研究輔助。
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-2">
            <div className="flex items-start gap-2 px-2.5 py-2 bg-amber-900/20 rounded border border-amber-900/50">
              <BookOpen className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-amber-300" />
              <div>
                <div className="font-semibold text-amber-200 mb-0.5">工具會做的</div>
                <div className="text-[11px]">整理產業趨勢框架、提出多空論述、產生研究清單、計算技術指標數值</div>
              </div>
            </div>
            <div className="flex items-start gap-2 px-2.5 py-2 bg-rose-900/15 rounded border border-rose-900/50">
              <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-rose-300" />
              <div>
                <div className="font-semibold text-rose-200 mb-0.5">工具不會做的</div>
                <div className="text-[11px]">不給目標價、不點名買賣、不保證報酬、不取代財報查證、不預測市場走勢</div>
              </div>
            </div>
            <div className="flex items-start gap-2 px-2.5 py-2 bg-emerald-900/15 rounded border border-emerald-900/50">
              <UserCheck className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-emerald-300" />
              <div>
                <div className="font-semibold text-emerald-200 mb-0.5">使用者責任</div>
                <div className="text-[11px]">自行查證財報、自行評估風險、自負盈虧；必要時諮詢合格之財務顧問</div>
              </div>
            </div>
          </div>

          <p className="pt-1 text-[11px] text-amber-200/80">
            AI 內容可能有誤、過時或不完整。把它當「研究起點」，不要當「投資結論」。
          </p>
        </div>
      )}
    </div>
  );
}

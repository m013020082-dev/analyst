import { Info } from 'lucide-react';

export function StockDisclaimerBanner() {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-900/50 border border-gray-800 rounded text-[11px] text-gray-500">
      <Info className="w-3 h-3 flex-shrink-0" />
      <span>AI 觀點 — 訓練資料可能過時，具體數字（股價、財報、市佔率）請以最新公開資訊為準。</span>
    </div>
  );
}

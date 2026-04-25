import { useState } from 'react';
import { TrendingUp, Brain, BarChart3, Sparkles, X, ArrowRight } from 'lucide-react';

const KEY = 'stock_onboarded';

export function isOnboarded(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

function markOnboarded() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* ignore */
  }
}

interface Props {
  onTryIndustry: () => void;
  onTryOpinion: () => void;
  onTryIndicators: () => void;
  onSkip: () => void;
}

interface Card {
  title: string;
  description: string;
  example: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  onClick: () => void;
}

export function StocksOnboarding({ onTryIndustry, onTryOpinion, onTryIndicators, onSkip }: Props) {
  const [closing, setClosing] = useState(false);

  const wrap = (action: () => void) => () => {
    markOnboarded();
    setClosing(true);
    action();
  };

  const skip = () => {
    markOnboarded();
    setClosing(true);
    onSkip();
  };

  if (closing) return null;

  const cards: Card[] = [
    {
      title: '產業趨勢',
      description: '結構性驅動 / 風險 / 監控指標',
      example: '範例：AI 基礎設施',
      icon: TrendingUp,
      color: 'border-indigo-700 hover:border-indigo-500 hover:bg-indigo-900/20',
      onClick: wrap(onTryIndustry),
    },
    {
      title: '個股觀點',
      description: '商業模式 / 護城河 / Bull vs Bear',
      example: '範例：台積電 (tsm.us)',
      icon: Brain,
      color: 'border-purple-700 hover:border-purple-500 hover:bg-purple-900/20',
      onClick: wrap(onTryOpinion),
    },
    {
      title: '技術指標',
      description: '自動抓 K 線 / MA / RSI / MACD',
      example: '範例：Apple (aapl.us)',
      icon: BarChart3,
      color: 'border-cyan-700 hover:border-cyan-500 hover:bg-cyan-900/20',
      onClick: wrap(onTryIndicators),
    },
  ];

  return (
    <div className="mt-3 bg-gradient-to-br from-gray-900 via-gray-900 to-indigo-950/30 border border-gray-800 rounded-lg p-4 relative">
      <button
        onClick={skip}
        className="absolute top-2 right-2 p-1 text-gray-500 hover:text-gray-300 transition-colors"
        title="略過介紹"
      >
        <X className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-2 mb-3 pr-8 flex-wrap">
        <Sparkles className="w-4 h-4 text-indigo-300 flex-shrink-0" />
        <h2 className="text-sm font-semibold text-gray-200 whitespace-nowrap">研究輔助 · 三種使用方式</h2>
        <span className="text-xs text-gray-500 hidden sm:inline">點擊任一卡片立即試用</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.title}
              onClick={c.onClick}
              className={`text-left bg-gray-900/60 border rounded-lg p-3 transition-colors group ${c.color}`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <Icon className="w-4 h-4 text-gray-300" />
                <span className="text-sm font-semibold text-gray-200">{c.title}</span>
                <ArrowRight className="w-3 h-3 ml-auto text-gray-600 group-hover:text-gray-300 transition-colors" />
              </div>
              <div className="text-xs text-gray-400 mb-1">{c.description}</div>
              <div className="text-[11px] text-gray-500">{c.example}</div>
            </button>
          );
        })}
      </div>

      <div className="mt-3 text-[11px] text-gray-500">
        所有結果都會自動存到本機歷史紀錄；想隨時清除可按右上的「重置工具」按鈕。
      </div>
    </div>
  );
}

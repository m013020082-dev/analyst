import { useState } from 'react';
import { Copy, Download, Check } from 'lucide-react';
import { copyToClipboard, downloadMarkdown } from './exportUtils';

interface Props {
  markdown: string;
  filename: string;
}

export function ExportButtons({ markdown, filename }: Props) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(markdown);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleCopy}
        className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-gray-200 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
      >
        {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
        {copied ? '已複製' : '複製 Markdown'}
      </button>
      <button
        onClick={() => downloadMarkdown(markdown, filename)}
        className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-gray-400 hover:text-gray-200 bg-gray-800 hover:bg-gray-700 rounded border border-gray-700 transition-colors"
      >
        <Download className="w-3 h-3" />
        下載 .md
      </button>
    </div>
  );
}

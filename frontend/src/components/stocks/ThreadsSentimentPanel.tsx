import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, AtSign, ExternalLink } from 'lucide-react';
import clsx from 'clsx';
import { fetchThreadsSentiment, ThreadsSentiment } from '../../api/client';

export function ThreadsSentimentPanel() {
  const [data, setData] = useState<ThreadsSentiment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load(false);
  }, []);

  const load = async (force: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchThreadsSentiment(force);
      setData(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : '抓取失敗');
    } finally {
      setLoading(false);
    }
  };

  const generatedAgo = (iso: string) => {
    const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
    if (min < 60) return `${min} 分鐘前`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h} 小時前`;
    return `${Math.floor(h / 24)} 天前`;
  };

  return (
    <div className="space-y-4">
      <div className="bg-purple-900/10 border border-purple-900 rounded-lg p-3 text-xs text-purple-200">
        <strong className="font-semibold">@ Threads 輿情：</strong>
        用 Playwright + 你的 cookies 開無頭瀏覽器，搜尋「台股 / 股票 / 台積電目標價 / 個股分析」抓貼文 + ticker。
        <strong className="text-purple-300">看年輕族群在熱什麼話題，重點不是準度而是情緒擴散。</strong>
        <div className="mt-1 text-[10px] text-purple-400/80">
          資料源：threads.com 搜尋 · cookies 來自你的 .env · 1 小時 cache · 滾動 3 屏抓貼文
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 flex items-center gap-2 flex-wrap">
        <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2 flex-1">
          <AtSign className="w-4 h-4 text-purple-400" />
          Threads 台股掃描
        </h2>
        <button
          onClick={() => load(true)}
          disabled={loading}
          className="px-3 py-1 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-700 text-white text-xs rounded inline-flex items-center gap-1"
        >
          {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          {loading ? '抓取中（~1 分鐘）...' : '重新抓取'}
        </button>
      </div>
      {error && <div className="px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">{error}</div>}

      {data && (
        <>
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-purple-300">
                熱門 ticker（{data.hotTickers.length} 檔）
              </h3>
              <span className="text-[10px] text-gray-500">
                共 {data.postCount} 篇 / {generatedAgo(data.generatedAt)}更新
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-800 text-gray-400">
                  <tr>
                    <th className="px-3 py-2 text-left">Ticker</th>
                    <th className="px-3 py-2 text-right">提及</th>
                    <th className="px-3 py-2 text-left">內文片段</th>
                  </tr>
                </thead>
                <tbody>
                  {data.hotTickers.map((t) => (
                    <tr key={t.ticker} className="border-t border-gray-800 hover:bg-gray-800/40">
                      <td className="px-3 py-2 font-mono text-cyan-300">{t.ticker}</td>
                      <td className="px-3 py-2 text-right font-mono text-purple-300">{t.mentions}</td>
                      <td className="px-3 py-2 text-gray-300 text-[11px]">{(t.samples[0] || '').slice(0, 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 text-sm font-semibold text-purple-300">
              貼文列表（前 {Math.min(50, data.posts.length)} 篇）
            </div>
            <div className="divide-y divide-gray-800 max-h-[600px] overflow-y-auto">
              {data.posts.slice(0, 50).map((p, i) => (
                <a
                  key={p.postUrl}
                  href={p.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block px-3 py-2 hover:bg-gray-800/40 transition-colors"
                >
                  <div className="flex items-start gap-2">
                    <span className="text-[10px] text-gray-500 font-mono w-5 mt-0.5 shrink-0">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] text-purple-400 mb-0.5">{p.username || '@?'}</div>
                      <div className="text-xs text-gray-200 line-clamp-3 whitespace-pre-wrap">{p.content}</div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {p.tickers.map((t) => (
                          <span key={t} className="text-[10px] bg-cyan-900/40 border border-cyan-800 text-cyan-300 px-1.5 rounded font-mono">{t}</span>
                        ))}
                      </div>
                    </div>
                    <ExternalLink className="w-3 h-3 text-gray-600 shrink-0 mt-1" />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

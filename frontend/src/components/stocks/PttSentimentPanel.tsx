import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, MessageSquare, ExternalLink, ThumbsUp } from 'lucide-react';
import clsx from 'clsx';
import { fetchPttSentiment, PttSentiment } from '../../api/client';

export function PttSentimentPanel() {
  const [data, setData] = useState<PttSentiment | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pages, setPages] = useState(5);

  useEffect(() => {
    load(false);
  }, []);

  const load = async (force: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchPttSentiment(pages, force);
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
      <div className="bg-orange-900/10 border border-orange-900 rounded-lg p-3 text-xs text-orange-200">
        <strong className="font-semibold">📋 PTT 股票板輿情：</strong>
        爬 ptt.cc/bbs/Stock 最近 N 頁，依「股票期貨清單」過濾真實 ticker，依推 / 噓票數判斷散戶情緒。
        <strong className="text-orange-300">適合看「散戶在熱什麼」，不適合長期投資依據。</strong>
        <div className="mt-1 text-[10px] text-orange-400/80">
          資料源：ptt.cc/bbs/Stock + over18 cookie · 1 小時 cache · 標題抽 ticker（限股期 247 檔）
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2 flex-1">
            <MessageSquare className="w-4 h-4 text-orange-400" />
            PTT 股票板掃描
          </h2>
          <div className="flex items-center gap-1 text-xs">
            <span className="text-gray-500">頁數：</span>
            {[3, 5, 10].map((n) => (
              <button
                key={n}
                onClick={() => setPages(n)}
                className={clsx(
                  'px-2 py-0.5 rounded',
                  pages === n ? 'bg-orange-700 text-white' : 'bg-gray-800 text-gray-400 hover:text-orange-300'
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <button
            onClick={() => load(true)}
            disabled={loading}
            className="px-3 py-1 bg-orange-600 hover:bg-orange-700 disabled:bg-gray-700 text-white text-xs rounded inline-flex items-center gap-1"
          >
            {loading ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            {loading ? '抓取中...' : '重新抓取'}
          </button>
        </div>
        {error && <div className="mt-2 px-3 py-2 bg-red-900/20 border border-red-800 rounded text-red-400 text-xs">{error}</div>}
      </div>

      {data && (
        <>
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-orange-300">
                熱門 ticker（{data.hotTickers.length} 檔）
              </h3>
              <span className="text-[10px] text-gray-500">
                共 {data.articleCount} 篇 / {generatedAgo(data.generatedAt)}更新
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-800 text-gray-400">
                  <tr>
                    <th className="px-3 py-2 text-left">Ticker</th>
                    <th className="px-3 py-2 text-right">提及</th>
                    <th className="px-3 py-2 text-right">推 - 噓</th>
                    <th className="px-3 py-2 text-left">熱門標題（最高推）</th>
                  </tr>
                </thead>
                <tbody>
                  {data.hotTickers.map((t) => (
                    <tr key={t.ticker} className="border-t border-gray-800 hover:bg-gray-800/40">
                      <td className="px-3 py-2 font-mono text-cyan-300">{t.ticker}</td>
                      <td className="px-3 py-2 text-right font-mono text-orange-300">{t.mentions}</td>
                      <td className={clsx('px-3 py-2 text-right font-mono',
                        t.pushSum >= 50 ? 'text-emerald-300 font-bold' :
                        t.pushSum > 0 ? 'text-emerald-400' :
                        t.pushSum < 0 ? 'text-rose-400' : 'text-gray-500'
                      )}>
                        {t.pushSum >= 0 ? '+' : ''}{t.pushSum}
                      </td>
                      <td className="px-3 py-2 text-gray-300 text-[11px]">{t.titles[0]?.slice(0, 70) || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 text-sm font-semibold text-orange-300">
              最近文章（前 {Math.min(50, data.articles.length)} 篇）
            </div>
            <div className="divide-y divide-gray-800 max-h-[600px] overflow-y-auto">
              {data.articles.slice(0, 50).map((a, i) => (
                <a
                  key={a.link}
                  href={a.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-2 px-3 py-2 hover:bg-gray-800/40 transition-colors"
                >
                  <span className="text-[10px] text-gray-500 font-mono w-5 mt-0.5">{i + 1}</span>
                  <span className={clsx('text-[11px] font-mono w-10 text-right shrink-0 mt-0.5 inline-flex items-center justify-end gap-0.5',
                    a.pushCount >= 50 ? 'text-emerald-300 font-bold' :
                    a.pushCount > 0 ? 'text-emerald-400' :
                    a.pushCount < 0 ? 'text-rose-400' : 'text-gray-500'
                  )}>
                    <ThumbsUp className="w-2.5 h-2.5" />
                    {a.pushCount === 100 ? '爆' : a.pushCount}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-gray-200 line-clamp-2">{a.title}</div>
                    <div className="text-[10px] text-gray-500 mt-0.5">
                      {a.author} · {a.date}
                    </div>
                  </div>
                  <ExternalLink className="w-3 h-3 text-gray-600 mt-1 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

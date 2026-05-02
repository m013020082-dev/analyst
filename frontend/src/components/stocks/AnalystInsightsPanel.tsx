import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Youtube, TrendingUp, TrendingDown, ExternalLink, Eye } from 'lucide-react';
import clsx from 'clsx';
import { fetchAnalystInsights, fetchCachedAnalystInsights, AnalystInsights } from '../../api/client';

const MARKET_LABEL = {
  bullish: { text: '🟢 偏多', color: 'bg-emerald-700 text-emerald-50' },
  bearish: { text: '🔴 偏空', color: 'bg-rose-700 text-rose-50' },
  mixed: { text: '🟡 分歧', color: 'bg-amber-700 text-amber-50' },
};

export function AnalystInsightsPanel() {
  const [data, setData] = useState<AnalystInsights | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 開啟時先看 cache
    setLoading(true);
    fetchCachedAnalystInsights()
      .then((r) => {
        if (r.has_cache && r.data) setData(r.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const r = await fetchAnalystInsights(true);
      setData(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : '更新失敗');
    } finally {
      setRefreshing(false);
    }
  };

  const handleFirstScan = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetchAnalystInsights(false);
      setData(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : '掃描失敗');
    } finally {
      setLoading(false);
    }
  };

  const generatedAgo = (iso: string): string => {
    const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
    if (min < 60) return `${min} 分鐘前`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h} 小時前`;
    return `${Math.floor(h / 24)} 天前`;
  };

  return (
    <div className="space-y-4">
      <div className="bg-red-900/10 border border-red-900 rounded-lg p-3 text-xs text-red-200">
        <strong className="font-semibold">📺 分析師風向：</strong>
        每天抓 YouTube 過去 7 天熱門台股分析師影片（top 30，依 views × 新鮮度加權），AI 摘出
        <strong className="text-red-300"> 共識多空 / 推薦個股 / 目標價</strong>。
        <strong> 不是建議，是「市場共識長什麼樣子」的快照。</strong>
        <div className="mt-1 text-[10px] text-red-400/80">
          資料源：YouTube Data API v3 + yt-dlp 字幕 + MiniMax 摘要 · 6 小時 cache
        </div>
      </div>

      {!data && !loading && !refreshing && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-center">
          <Youtube className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <p className="text-gray-300 text-sm mb-4">尚未建立資料庫，第一次掃描需 ~1 分鐘</p>
          <button
            onClick={handleFirstScan}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded inline-flex items-center gap-2"
          >
            <Youtube className="w-4 h-4" />
            開始掃描
          </button>
          {error && <div className="mt-3 text-rose-400 text-xs">{error}</div>}
        </div>
      )}

      {loading && !data && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 text-center text-cyan-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
          掃描 30 部影片 + AI 摘要，請稍候 ~1 分鐘 ...
        </div>
      )}

      {data && (
        <>
          {/* 大盤共識 */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                大盤共識（依加權投票）
              </h2>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-gray-500">{generatedAgo(data.generatedAt)}更新</span>
                <button
                  onClick={handleRefresh}
                  disabled={refreshing}
                  className="px-2 py-0.5 rounded border border-gray-700 hover:border-cyan-700 hover:text-cyan-300 text-gray-400 inline-flex items-center gap-1"
                >
                  {refreshing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                  {refreshing ? '更新中（~1分鐘）' : '立即重抓'}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 mb-3">
              <span className={clsx('px-3 py-1 rounded font-bold text-sm', MARKET_LABEL[data.market_consensus.verdict].color)}>
                {MARKET_LABEL[data.market_consensus.verdict].text}
              </span>
              <div className="flex-1 flex items-center gap-1 text-xs">
                <span className="text-emerald-400">看多 {data.market_consensus.up}%</span>
                <span className="text-gray-600">/</span>
                <span className="text-amber-400">震盪 {data.market_consensus.sideways}%</span>
                <span className="text-gray-600">/</span>
                <span className="text-rose-400">看空 {data.market_consensus.down}%</span>
              </div>
            </div>

            {data.market_consensus.notes.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] text-gray-500 mb-1">主要觀點摘要：</div>
                {data.market_consensus.notes.map((n, i) => (
                  <div key={i} className="text-[11px] text-gray-300 px-2 py-1 bg-gray-800/50 rounded">{n}</div>
                ))}
              </div>
            )}
          </div>

          {/* Top Picks */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-200 flex items-center gap-2">
                <Youtube className="w-4 h-4 text-red-400" />
                分析師熱門個股（依加權討論度）
              </h2>
              <span className="text-[10px] text-gray-500">{data.top_picks.length} 檔被討論</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-800 text-gray-400">
                  <tr>
                    <th className="px-3 py-2 text-left">Ticker</th>
                    <th className="px-3 py-2 text-left">名稱</th>
                    <th className="px-3 py-2 text-right" title="影片中提到次數">提及</th>
                    <th className="px-3 py-2 text-right" title="新鮮度 × 觀看數加權">權重</th>
                    <th className="px-3 py-2 text-center">態度</th>
                    <th className="px-3 py-2 text-right" title="影片中提到的目標價平均">目標價</th>
                    <th className="px-3 py-2 text-left">範圍</th>
                    <th className="px-3 py-2 text-center" title="PTT 股票板提及次數">PTT</th>
                    <th className="px-3 py-2 text-right" title="推 - 噓 票數總和">推噓</th>
                  </tr>
                </thead>
                <tbody>
                  {data.top_picks.map((p) => {
                    const buyish = p.stance_buy > p.stance_sell;
                    const sellish = p.stance_sell > p.stance_buy;
                    return (
                      <tr key={p.ticker || p.name} className="border-t border-gray-800 text-gray-300 hover:bg-gray-800/40">
                        <td className="px-3 py-2 font-mono text-cyan-300">{p.ticker || '—'}</td>
                        <td className="px-3 py-2">{p.name || '—'}</td>
                        <td className="px-3 py-2 text-right font-mono">{p.raw_mentions}</td>
                        <td className="px-3 py-2 text-right font-mono text-pink-300 font-bold">{p.weighted_mentions.toFixed(1)}</td>
                        <td className="px-3 py-2 text-center">
                          {buyish ? (
                            <span className="text-emerald-400 inline-flex items-center gap-0.5"><TrendingUp className="w-3 h-3" />多</span>
                          ) : sellish ? (
                            <span className="text-rose-400 inline-flex items-center gap-0.5"><TrendingDown className="w-3 h-3" />空</span>
                          ) : (
                            <span className="text-gray-500">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-amber-300">
                          {p.target_consensus !== null ? p.target_consensus.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[10px] text-gray-500">
                          {p.target_prices.length > 0
                            ? `${Math.min(...p.target_prices).toFixed(0)} ~ ${Math.max(...p.target_prices).toFixed(0)}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2 text-center font-mono text-[11px]">
                          {p.ptt_mentions && p.ptt_mentions > 0 ? (
                            <span className="text-orange-300">📋 {p.ptt_mentions}</span>
                          ) : (
                            <span className="text-gray-600">—</span>
                          )}
                        </td>
                        <td className={clsx('px-3 py-2 text-right font-mono text-[11px]',
                          (p.ptt_push_sum ?? 0) > 50 ? 'text-emerald-300 font-bold' :
                          (p.ptt_push_sum ?? 0) > 0 ? 'text-emerald-400' :
                          (p.ptt_push_sum ?? 0) < 0 ? 'text-rose-400' : 'text-gray-500'
                        )}>
                          {p.ptt_push_sum !== undefined && p.ptt_push_sum !== 0
                            ? (p.ptt_push_sum >= 0 ? '+' : '') + p.ptt_push_sum
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 影片清單 */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <div className="px-4 py-2 border-b border-gray-800 text-sm font-semibold text-gray-200 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-gray-400" />
                Top 30 熱門影片
              </span>
              <span className="text-[10px] text-gray-500">{data.digestedCount}/{data.videoCount} 部已 AI 摘要</span>
            </div>
            <div className="divide-y divide-gray-800 max-h-[500px] overflow-y-auto">
              {data.videos.map((v, i) => (
                <a
                  key={v.videoId}
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-start gap-3 px-3 py-2 hover:bg-gray-800/40 transition-colors"
                >
                  <span className="text-[10px] text-gray-500 font-mono w-5 mt-0.5">{i + 1}</span>
                  <span className="text-[11px] text-pink-300 font-mono w-12 mt-0.5">{v.weight.toFixed(1)}×</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-gray-200 line-clamp-2">{v.title}</div>
                    <div className="text-[10px] text-gray-500 mt-0.5">
                      {v.channel} · {v.viewCount.toLocaleString()} views · {v.publishedAt.slice(0, 10)}
                      {v.has_digest && <span className="ml-1 text-emerald-500">✓ 已摘要</span>}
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

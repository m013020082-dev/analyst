# 遷移到新機器 — Setup Guide

## 一、必裝環境

| 軟體 | 版本 | 用途 |
|---|---|---|
| Node.js | ≥ 20 | backend (Express + tsx) + frontend (Vite) |
| Python | ≥ 3.10 | yt-dlp 抓 YouTube 字幕 + ffmpeg |
| Git | any | 版本控制 |
| Chrome / Edge | any | 看 frontend |

## 二、複製專案

```bash
# 用 git
git clone <repo-url> analyst
cd analyst

# 或直接搬整個資料夾（保留 .git 即可）
```

## 三、安裝相依

### Node 端

```bash
cd backend
npm install
# postinstall 自動 install Playwright Chromium
cd ../frontend
npm install
```

### Python 端（yt-dlp + ffmpeg）

```bash
pip install --user yt-dlp imageio-ffmpeg
# 驗證
python -m yt_dlp --version
python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"
```

## 四、設定金鑰

複製 `backend/.env.example` 為 `backend/.env`，填入：

| 變數 | 怎麼拿 | 必要 |
|---|---|---|
| `MINIMAX_API_KEY` | https://api.minimaxi.com → API Keys | ★ AI 都需要 |
| `FINMIND_TOKEN` | https://finmindtrade.com 註冊 | ★ 台股資料 |
| `FMP_API_KEY` | https://site.financialmodelingprep.com | 美股可選 |
| `YOUTUBE_API_KEY` | Google Cloud Console → APIs & Services → Credentials, 啟用 YouTube Data API v3 | 分析師風向 |
| `GROQ_API_KEY` | https://console.groq.com/keys | 沒字幕影片轉錄 |
| `THREADS_*` | 登入 threads.com → F12 → Application → Cookies | Threads 輿情 |

不填 Threads / Groq 也能跑，那個 sub-tab 顯示「未設定」即可。

## 五、第一次啟動

```bash
# Terminal 1: backend
cd backend
npm run dev   # 用 tsx watch（auto-reload）
# 看到 "Server running on http://localhost:3001"

# Terminal 2: frontend
cd frontend
npm run dev   # vite
# 看到 "Local: http://localhost:5173/"
```

開瀏覽器：http://localhost:5173/stocks.html

## 六、驗證

打開後右上角「✓ 系統正常 X/10」綠色 = 全綠通過。
若顯示「部分異常」，點 badge 看哪個資料源失敗 → 對應補 .env 或網路設定。

## 七、Cache 與資料

| 路徑 | 內容 | 要不要備份 |
|---|---|---|
| `backend/cache/analyst_insights.json` | YouTube 分析師摘要 | 否（會自動重抓）|
| `backend/cache/ptt_sentiment.json` | PTT 輿情快取 | 否 |
| `backend/cache/threads_sentiment.json` | Threads 輿情 | 否 |
| `backend/cache/yt_transcripts/*.json` | YouTube 字幕（永久 cache）| 想保留就帶 |

## 八、可能的踩雷

1. **Playwright Chromium 沒下載**：手動跑 `cd backend && npx playwright install chromium`
2. **Python 找不到**：確認 `python --version` 可用，PATH 有指到
3. **ffmpeg 沒裝**：`pip install --user imageio-ffmpeg`，Whisper 才能壓音檔
4. **Node 20 以下**：fetch / Playwright 可能有相容性問題，升級
5. **5173 / 3001 port 被占用**：改 `backend/.env` 的 `PORT`，frontend 改 `vite.config.ts`

## 九、把這台的 cache 一起帶過去（加快 Threads / 分析師風向）

```bash
# 從舊機器
zip -r cache.zip backend/cache/

# 到新機器
unzip cache.zip
```

## 十、開發指令速查

```bash
# Backend tsc 檢查
cd backend && npx tsc

# Frontend build
cd frontend && npm run build

# 系統健康檢查（直接 API）
curl http://localhost:3001/api/stocks/system-health | jq

# 測 PTT 抓取
curl http://localhost:3001/api/stocks/ptt-sentiment?refresh=1 | jq

# 測綜合評估（自選股）
curl -X POST http://localhost:3001/api/stocks/comprehensive \
  -H "Content-Type: application/json" \
  -d '{"tickers":["2330","2454","3105"]}' | jq
```

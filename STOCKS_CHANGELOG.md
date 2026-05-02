# 獨立股票/產業分析工具 — 自動化開發紀錄

## 2026-05-02 ~ 2026-05-03 — 多源輿情整合 + AI 摘要

**新增模組：**
- 📺 **分析師風向**：YouTube top 30 影片 → yt-dlp 字幕（沒字幕走 Groq Whisper）→ AI 萃取大盤共識 + 推薦個股 + 目標價
- 📋 **PTT 輿情**：爬 ptt.cc/bbs/Stock，依 TW_STOCK_FUTURES 過濾真 ticker，依推噓票判散戶情緒
- @ **Threads 輿情**：Playwright + 用戶 cookies，搜尋台股關鍵字抓貼文 + ticker 抽取
- 🎯 **綜合評估**升級：合併 Yahoo IBES + 爆發力 + 月營收 + RSI + PTT + Threads + YouTube 成 -100~+100 綜合評分 + 🟢🟡🔴 結論
- 🩺 **系統健康** Badge：頂端常駐，10 個資料源狀態一目了然，5 分鐘自動檢測
- 啟動背景刷新：PTT 1h、analyst-insights 6h（不阻塞啟動）
- comprehensive concurrency 從 5 → 20（247 檔掃描從 ~12s → ~1.5s cache hit）

**整合資料源：** FinMind / FMP / Yahoo Finance (IBES) / Google News RSS / 鉅亨網 / YouTube Data API / yt-dlp + Groq Whisper / PTT / Threads

---

**期間：** 2026-04-25 ~ 2026-04-27（自動 loop 模式，自走 31 輪 commits）
**範圍：** `frontend/src/components/stocks/`、`backend/src/{routes,services}/stocks*` 為主
**定位：** 研究輔助工具，**不構成投資建議**；所有結果都附免責聲明

## TL;DR

31 個 commit，把這個股票工具從「五個 AI 面板各做各的」升級為「跨面板連動 + 本機歷史 + 分享連結 + 自選股 + 真實資料抓取 + 鍵盤快捷鍵 + 獨立入口」的完整研究工作台。**完全沒有動到任何 Threads 相關的程式碼**（依使用者指示視這個專案為獨立工具）。

**獨立入口：** `http://localhost:5173/stocks.html`（不需 Google 登入）。

---

## 五大功能群組

### 1. AI 分析面板（產業 / 篩選 / 個股觀點 / 回測）

- 五個面板都接到後端 MiniMax Anthropic-compatible endpoint
- 每個結果區塊都可以一鍵：**複製 Markdown / 下載 .md / 複製分享連結**
- **localStorage 歷史紀錄**：每個面板自動存最多 20 筆，可命名筆記、復原、單筆刪除、一鍵清空
- **同業比較**：個股觀點下方可一鍵產生 3-5 個同業比較（多空維度），每個 peer 還有 ★加入自選 / ➜ 改分析這家
- **改良 Disclaimer**：可折疊的三欄式說明（會做的 / 不會做的 / 使用者責任）

### 2. 技術指標（純函式 + 真實資料）

- 後端純函式計算 MA5/20/60、RSI(14)、MACD（無外部 API、無 AI）
- **後端代理 stooq.com** 抓日線 CSV：輸入 ticker（如 `aapl.us` / `2330`）自動補後綴並抓 6 個月～5 年區間
- **三層 SVG 圖表**：
  - 價格 + MA 多線疊圖（白/橘/青/紫）
  - 成交量 bar（漲綠跌紅平灰）
  - RSI(14) 含 30/70 參考線
  - MACD 柱狀圖 + DIF/Signal 線
- 圖表 + 觀察結論 + 數值表格三層展示

### 3. 自選股 Watchlist

- **localStorage** 持久化（最多 100 筆，自動 dedup）
- 4 種來源標籤：手動 / 個股觀點 / 篩選 / 產業
- 每筆可附筆記（黃色 sticky note 樣式）
- **匯出 / 匯入 JSON**：合併或取代模式，去重 + 結果回報
- **多選 + 批次刪除**：checkbox UI，全選會考慮目前 filter
- **搜尋 + 5 種排序**（最新/最舊/Ticker/公司/來源），排序偏好持久化
- 每筆 quick action：→ 個股觀點 / → 技術指標（自動帶 ticker 進對應面板）

### 4. 跨面板連動（Pipeline）

```
產業趨勢 ──┬─→ 範例子題點擊 ──→ 研究候選名單（自動執行）
           │
研究候選名單 ─→ 範例公司點擊 ──→ 個股觀點（自動執行）
                                     │
                                     ├─→ 同業比較（內嵌結果）
                                     │     └─→ peer 點擊「改分析這家」
                                     │
                                     └─→ 加入自選股
                                           │
自選股 ──┬─→ 個股觀點（auto）
         └─→ 技術指標（自動抓 CSV）
```

所有跨面板跳轉透過 `pendingX` state 機制，並會自動開啟 advancedMode。

### 5. UX 與工程細節

- **第一次造訪 onboarding**：三張範例查詢卡片（產業/個股/技術指標），點擊立即執行
- **鍵盤快捷鍵**：Ctrl/⌘ + 1..6 切 sub-tab、`?` 顯示說明 overlay、`Esc` 關閉；input focus 時自動忽略
- **URL hash 分享連結**：`#stocks/<subtab>?key=value...`，4 個 AI 面板都能複製當前查詢條件（Screener 還原完整 criteria）
- **Loading skeleton**：5 種 variant（industry/screener/opinion/backtest/peer），用 animate-pulse 模擬實際結果布局
- **重置工具按鈕**：列出實際本機資料筆數，confirm 後清空 6 個 keys 並 reload
- **Backtest Python 骨架升級**：下載即可執行（內建 stooq fetch + matplotlib equity/drawdown/SMA 三層圖）
- **研究儀表板**：可折疊統計條，5 張卡片顯示各 history key 的條目數，點擊跳到對應 sub-tab
- **Watchlist 空狀態 quick-add**：6 顆熱門代碼 chip（AAPL/MSFT/NVDA/TSM/2330/0700.hk）降低首次門檻
- **Mobile 響應式**：toolbar gap 縮放、進階模式 label 統一、Backtest 市場/期間 grid 響應化
- **fetch-prices in-memory cache**：5 分鐘 TTL，200 條上限 LRU，X-Cache header 標記 HIT/MISS

### 6. 獨立入口（iteration 28）

`stocks.html` 是 vite multi-entry 中的獨立入口，**不經 LoginPage / AuthContext**：

```
frontend/
├── index.html              ← Threads 主入口（既有，不動）
├── stocks.html             ← 股票工具獨立入口（新增）
├── src/
│   ├── main.tsx            ← Threads 入口腳本（不動）
│   ├── main-stocks.tsx     ← stocks 入口腳本
│   └── StocksApp.tsx       ← minimal shell（小 logo + backend status + StocksTab）
└── vite.config.ts          ← 加 build.rollupOptions.input { main, stocks }
```

後端 stocks router (`/api/stocks/*`) 本來就無 authMiddleware，無需改動。

---

## Commit 列表

```
e72d867 feat(stocks): add SVG charts to indicators + drill-down from screener to opinion
500e3d4 feat(stocks): export results as Markdown / copy to clipboard
6bc6446 feat(stocks): add localStorage history to 4 AI panels
fdb61aa feat(stocks): export backtest plan as runnable Python skeleton
b0eb871 feat(stocks): TechnicalIndicators 支援 ticker 自動抓 CSV
db4cc7c feat(stocks): 研究筆記附在 history entry + 改良 disclaimer banner
b2d091a feat(stocks): 自選股 watchlist 與跨面板連動
9e567c5 feat(stocks): 個股觀點加「同業比較」按鈕
35ab87c feat(stocks): 圖表加成交量視覺化
5c8e68b feat(stocks): Industry themes 點擊跳到 Screener 並自動執行
ba264d3 feat(stocks): 五個 AI 結果區塊統一 loading skeleton
b5cb4f7 feat(stocks): 加「重置工具」按鈕一鍵清除本機資料
8055abe feat(stocks): backtest Python 骨架升級為立即可執行範例
9100a4a feat(stocks): Watchlist 匯出/匯入 JSON
4af4a7a feat(stocks): WatchlistPanel 加搜尋與排序
eb20d72 feat(stocks): WatchlistPanel 多選 + 批次刪除
b1ddbf3 feat(stocks): peer card 加「改分析這家」與「加入自選」按鈕
43f270d feat(stocks): URL hash 分享連結 + tab/查詢條件持久化
dabd234 refactor(stocks): 累積清理（合併 lucide imports + 整理 state 順序）
c5d7f8c fix(stocks): Screener URL hash 還原完整 criteria
893ae83 feat(stocks): 第一次造訪顯示 onboarding 卡片
2e6dfa7 feat(stocks): 鍵盤快捷鍵 + 快捷鍵說明 overlay
626ddb9 docs(stocks): 加入 STOCKS_CHANGELOG.md
276af6d feat(stocks): 研究儀表板顯示本機累積資料
417350a fix(stocks): mobile 響應式微調
13208c5 perf(stocks): fetch-prices 加 in-memory cache（5min TTL）
6f9aedb chore: 修正 .claude/launch.json 的 cwd 路徑
0a348c7 feat(stocks): 獨立入口頁 stocks.html（不需 Google 登入）
f38ac83 fix(stocks): onboarding 標題擠版 + CHANGELOG 補啟動方式
eceb657 docs: README 加入「Stock Research Workbench」獨立章節
e3fd5dc feat(stocks): WatchlistPanel 空狀態加 quick-add 按鈕
```

---

## 開發方式說明

- **自動 loop 模式**：使用 `/loop` 跑 dynamic 自走，每輪 60 秒間隔，挑一個最有價值的未完成項目，實作 + 驗證 + commit
- **驗證策略**：每輪改動後跑 `cd frontend && npx tsc --noEmit`；後端動到 `.ts` 才會 `npm install --no-save typescript@5.3.2 && npx tsc`
- **不動 Threads 程式**：嚴格守住 scope；連 `App.tsx` 的頂層 tab 都沒改，Threads workbench 仍然可以運作
- **不增加依賴**：所有圖表用純 SVG，所有持久化用 `localStorage`，所有 AI 透過既有的 MiniMax SDK 路徑

## 啟動方式

獨立股票工具（不需 Google 登入）：

```bash
# 後端
cd backend
npm install
npm run dev   # http://localhost:3001

# 前端（另一個 terminal）
cd frontend
npm install
npm run dev
```

開瀏覽器：

- **`http://localhost:5173/stocks.html`** — 獨立股票工具入口（推薦）
- `http://localhost:5173/` — Threads 主介面（需 Google 登入；股票工具仍是其中一個 sub-tab）

Production build：`npm run build` 會同時產出 `dist/index.html` 與 `dist/stocks.html` 兩個 entry。

## 關鍵檔案

```
frontend/src/components/stocks/
├── StocksTab.tsx                  ← 主路由 + hash + 快捷鍵 + 重置工具
├── StockDisclaimerBanner.tsx      ← 可折疊三欄式免責
├── StocksOnboarding.tsx           ← 第一次造訪卡片
├── ShortcutsOverlay.tsx           ← 快捷鍵 modal
├── IndustryAnalysisPanel.tsx      ← 產業趨勢
├── StockScreenerPanel.tsx         ← 候選名單
├── WatchlistPanel.tsx             ← 自選股（最大檔案）
├── StockOpinionPanel.tsx          ← 個股觀點 + 同業比較
├── BacktestPlanPanel.tsx          ← 回測 + Python 匯出
├── TechnicalIndicatorsPanel.tsx   ← 技術指標 + 圖表
├── AnalysisSkeleton.tsx           ← 5 種 loading variant
├── HistoryDropdown.tsx            ← 歷史 dropdown + 筆記
├── ExportButtons.tsx              ← Markdown 複製 / 下載
├── exportUtils.ts                 ← 5 種 result → markdown / Python
├── stocksUrlState.ts              ← hash parse / write / share
├── useAnalysisHistory.ts          ← localStorage history hook
├── useWatchlist.ts                ← watchlist hook
└── useStocksKeyboard.ts           ← 全域鍵盤快捷鍵 hook

backend/src/
├── routes/stocks.ts               ← /api/stocks/{disclaimer,industry-analysis,screen,opinion,backtest-plan,indicators,fetch-prices,peer-comparison}
└── services/
    ├── stockAnalyzerService.ts    ← MiniMax 呼叫 + 各 prompt
    └── technicalIndicatorService.ts  ← MA / RSI / MACD 純函式
```

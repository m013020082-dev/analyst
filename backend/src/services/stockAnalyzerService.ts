/**
 * 產業趨勢與選股研究助手
 *
 * 重要原則：
 * - 本服務僅產出「研究框架」與「公開資訊整理」，不提供買賣建議
 * - 所有輸出皆需附上免責聲明
 * - 不保證報酬率，不指名「起漲點」
 * - 內容定位為教育性質
 *
 * 使用 MiniMax 的 Anthropic-compatible endpoint:
 *   https://api.minimaxi.com/anthropic
 * 金鑰透過 MINIMAX_API_KEY 環境變數讀取，請勿硬編在程式碼中。
 */

import Anthropic from '@anthropic-ai/sdk';
import { convertToTraditional } from './antiSpamService';
import { fetchTaiwanStockPrice } from './finmindService';
import { fmpQuote } from './fmpService';

let _client: Anthropic | null = null;
function getClient(): Anthropic {
  const apiKey = process.env.MINIMAX_API_KEY || '';
  const baseURL = process.env.MINIMAX_BASE_URL || 'https://api.minimaxi.com/anthropic';
  if (!apiKey) {
    throw new Error('MINIMAX_API_KEY 未設定，請於 backend/.env 中設定後重啟後端');
  }
  if (!_client) {
    _client = new Anthropic({ apiKey, baseURL });
  }
  return _client;
}

function getModel(): string {
  return process.env.MINIMAX_MODEL || 'MiniMax-M2.7-highspeed';
}

const SYSTEM_PROMPT_TC =
  '你必須嚴格使用繁體中文（台灣用字）回應，絕對禁止出現任何簡體字。' +
  '你是一位資深產業研究員與選股分析師，使用者是有經驗的個人投資者，能自行判斷你的觀點。' +
  '請給出具體的方向性觀點（看多/看空/中性）、合理的估值區間、明確的進出場條件 — 不要打太極。' +
  '對於你不確定或可能過時的部分（例如最新財報數字、即時股價），請明確標註「需自行查證」或「我訓練資料截止日後可能已改變」。' +
  '不要捏造具體數字。寧可說「未取得即時資料」也不要編造。';

export const STOCK_DISCLAIMER =
  'AI 觀點，使用者自行判斷。資料可能過時，數字請自行查證。';

// 新聞摘要：吃一批新聞標題，AI 摘要出共識目標價 + 催化劑 + 風險
export interface NewsSummaryInput {
  ticker: string;
  name?: string;
  current_price?: number | null;
  yahoo_target_mean?: number | null;
  articles: { title: string; source: string; published_at: string }[];
}

export interface NewsSummaryResult {
  one_liner: string;
  broker_targets: { broker: string; target: number | null; date: string; note?: string }[];
  consensus: { min: number | null; max: number | null; median: number | null; n: number } | null;
  catalysts: string[];
  risks: string[];
  disclaimer: string;
}

export async function summarizeNews(req: NewsSummaryInput): Promise<NewsSummaryResult> {
  if (!req.articles || req.articles.length === 0) {
    return {
      one_liner: '無新聞可摘要',
      broker_targets: [],
      consensus: null,
      catalysts: [],
      risks: [],
      disclaimer: STOCK_DISCLAIMER,
    };
  }

  const articleList = req.articles
    .slice(0, 20)
    .map((a, i) => `[${i + 1}] ${a.published_at?.slice(0, 10) || '?'} ${a.source} | ${a.title}`)
    .join('\n');

  const ctx = [
    req.name ? `公司：${req.name}（${req.ticker}）` : `代碼：${req.ticker}`,
    typeof req.current_price === 'number' ? `現價：${req.current_price}` : '',
    typeof req.yahoo_target_mean === 'number' ? `Yahoo 分析師共識目標價：${req.yahoo_target_mean.toFixed(0)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = `你是台股研究員。下面是這檔股票最近的新聞標題清單。請從標題裡萃取資訊並輸出結構化摘要。

${ctx}

新聞標題：
${articleList}

請只輸出以下 JSON：
{
  "one_liner": "60 字內：這檔股票最近的關鍵故事 + 市場態度（看多 / 看空 / 分歧）",
  "broker_targets": [
    { "broker": "券商或機構名（從標題抽，例 大摩、高盛、Factset、外資、CMoney 散戶等）",
      "target": 數字（無數字填 null）,
      "date": "YYYY-MM-DD（從標題或日期欄推估）",
      "note": "20 字內：上修 / 下修 / 維持 / 散戶估算 等" }
  ],
  "consensus": {
    "min": broker_targets 裡最低的目標價,
    "max": broker_targets 裡最高的目標價,
    "median": 中位數,
    "n": broker_targets 列表的長度
  },
  "catalysts": ["80 字內：標題中提到的看多催化劑（題材 / 訂單 / 新產品 / 法說 / 業績）"],
  "risks": ["80 字內：標題中提到的風險（衰退 / 客戶集中 / 競爭 / 高估值）"]
}

如果標題裡明確抽不到券商目標價，broker_targets 給 []，consensus 給 null。
catalysts / risks 各 3-6 項。
不要捏造標題沒有的資訊。`;

  const raw = await callMiniMax(prompt, 4096);
  const parsed = extractJson<{
    one_liner: string;
    broker_targets: { broker: string; target: number | null; date: string; note?: string }[];
    consensus: { min: number | null; max: number | null; median: number | null; n: number } | null;
    catalysts: string[];
    risks: string[];
  }>(raw);

  if (!parsed) {
    console.warn('[summarizeNews] parse failed. raw start:', raw.slice(0, 300));
    return {
      one_liner: '解析失敗（AI 回應無有效 JSON）',
      broker_targets: [],
      consensus: null,
      catalysts: [],
      risks: [],
      disclaimer: STOCK_DISCLAIMER,
    };
  }

  const tc = (s: string) => convertToTraditional(s || '');

  return {
    one_liner: tc(parsed.one_liner),
    broker_targets: (parsed.broker_targets || []).map((t) => ({
      broker: tc(t.broker),
      target: typeof t.target === 'number' && Number.isFinite(t.target) ? t.target : null,
      date: tc(t.date || ''),
      note: t.note ? tc(t.note) : undefined,
    })),
    consensus: parsed.consensus
      ? {
          min: typeof parsed.consensus.min === 'number' ? parsed.consensus.min : null,
          max: typeof parsed.consensus.max === 'number' ? parsed.consensus.max : null,
          median: typeof parsed.consensus.median === 'number' ? parsed.consensus.median : null,
          n: parsed.consensus.n || 0,
        }
      : null,
    catalysts: (parsed.catalysts || []).map(tc),
    risks: (parsed.risks || []).map(tc),
    disclaimer: STOCK_DISCLAIMER,
  };
}

async function callMiniMax(prompt: string, maxTokens = 4096): Promise<string> {
  const client = getClient();
  const response = await client.messages.create({
    model: getModel(),
    max_tokens: maxTokens,
    system: SYSTEM_PROMPT_TC,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.6,
  });

  const text = response.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('\n');

  return text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
}

function extractJson<T>(raw: string): T | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as T;
  } catch {
    return null;
  }
}

export interface IndustryAnalysisRequest {
  industry: string;
  region?: string;
  horizon_years?: number;
}

export interface IndustryAnalysisResult {
  industry: string;
  region: string;
  horizon_years: number;
  thesis: string;
  growth_drivers: string[];
  value_chain: { stage: string; description: string }[];
  key_risks: string[];
  monitoring_indicators: { indicator: string; meaning: string }[];
  example_themes: string[];
  disclaimer: string;
}

export async function analyzeIndustry(
  req: IndustryAnalysisRequest
): Promise<IndustryAnalysisResult> {
  const region = req.region || '台灣 / 全球';
  const horizon = req.horizon_years || 3;
  const industry = req.industry.trim();

  if (!industry) {
    throw new Error('industry 為必填欄位');
  }

  const prompt = `請以資深產業研究員身分，分析以下產業並給出明確的方向性觀點。
使用者是有經驗的個人投資者，可以自行判斷你的觀點。

產業：${industry}
地區範圍：${region}
觀察期間：未來 ${horizon} 年

請只輸出以下 JSON，不要任何其他文字：
{
  "thesis": "200 字內的核心觀點，描述為何此產業值得關注（或不值得）、結構性驅動因子為何，可以表達看多/看空/中性的傾向",
  "growth_drivers": ["驅動因子 1", "驅動因子 2", "驅動因子 3", "驅動因子 4"],
  "value_chain": [
    { "stage": "上游環節名稱", "description": "20 字內描述" },
    { "stage": "中游環節名稱", "description": "20 字內描述" },
    { "stage": "下游環節名稱", "description": "20 字內描述" }
  ],
  "key_risks": ["風險 1", "風險 2", "風險 3", "風險 4"],
  "monitoring_indicators": [
    { "indicator": "可量化指標名稱", "meaning": "代表的意義" },
    { "indicator": "可量化指標名稱", "meaning": "代表的意義" },
    { "indicator": "可量化指標名稱", "meaning": "代表的意義" },
    { "indicator": "可量化指標名稱", "meaning": "代表的意義" }
  ],
  "example_themes": ["可進一步研究的子題 1", "子題 2", "子題 3"]
}

可以點名產業中你認為比較有 edge 的公司（單一或多個）。對於可能過時的數字（例如市佔率、營收成長率），明確標註是大概的記憶值，請使用者自行查證。`;

  const raw = await callMiniMax(prompt, 4096);
  const parsed = extractJson<{
    thesis: string;
    growth_drivers: string[];
    value_chain: { stage: string; description: string }[];
    key_risks: string[];
    monitoring_indicators: { indicator: string; meaning: string }[];
    example_themes: string[];
  }>(raw);

  if (!parsed) {
    throw new Error('AI 回應無法解析為 JSON，請重試或調整產業名稱');
  }

  const tc = (s: string) => convertToTraditional(s || '');

  return {
    industry,
    region,
    horizon_years: horizon,
    thesis: tc(parsed.thesis),
    growth_drivers: (parsed.growth_drivers || []).map(tc),
    value_chain: (parsed.value_chain || []).map((v) => ({
      stage: tc(v.stage),
      description: tc(v.description),
    })),
    key_risks: (parsed.key_risks || []).map(tc),
    monitoring_indicators: (parsed.monitoring_indicators || []).map((m) => ({
      indicator: tc(m.indicator),
      meaning: tc(m.meaning),
    })),
    example_themes: (parsed.example_themes || []).map(tc),
    disclaimer: STOCK_DISCLAIMER,
  };
}

export interface ScreenerCriteria {
  industry?: string;
  region?: string;
  market_cap?: 'small' | 'mid' | 'large' | 'any';
  growth_profile?: 'high_growth' | 'stable' | 'turnaround' | 'any';
  notes?: string;
}

export interface ScreenerCandidate {
  category: string;
  rationale: string;
  example_companies: string[];
  due_diligence_checklist: string[];
}

export interface ScreenerResult {
  criteria: ScreenerCriteria;
  framework_summary: string;
  candidates: ScreenerCandidate[];
  red_flags: string[];
  disclaimer: string;
}

export async function buildScreenerFramework(
  criteria: ScreenerCriteria
): Promise<ScreenerResult> {
  const industry = (criteria.industry || '').trim() || '未指定（廣泛市場）';
  const region = criteria.region || '台股 / 美股';
  const marketCap = criteria.market_cap || 'any';
  const growth = criteria.growth_profile || 'any';
  const notes = (criteria.notes || '').trim();

  const prompt = `請以資深選股分析師身分，根據下列篩選條件，產出「候選名單」並點名你覺得有 edge 的公司。
使用者是有經驗的個人投資者，會自行查證。

篩選條件：
- 產業：${industry}
- 市場：${region}
- 市值偏好：${marketCap}
- 成長型態：${growth}
- 額外備註：${notes || '無'}

請只輸出以下 JSON：
{
  "framework_summary": "100 字內，說明依此條件的選股邏輯與你的視角",
  "candidates": [
    {
      "category": "候選類別名稱（例：先進封裝設備、HBM 記憶體模組）",
      "rationale": "30 字內，說明為何看好此類別",
      "example_companies": ["你認為較有 edge 的具體公司 1", "公司 2"],
      "due_diligence_checklist": ["自行驗證項目 1（例：最新季營收年增率是否 > 30%）", "項目 2", "項目 3"]
    }
  ],
  "red_flags": ["此類型公司常見的警訊 1", "警訊 2", "警訊 3"]
}

candidates 請給 3 至 5 個類別。可以直接點名公司，但對最新財報數字標註「需自行查證」。`;

  const raw = await callMiniMax(prompt, 4096);
  const parsed = extractJson<{
    framework_summary: string;
    candidates: ScreenerCandidate[];
    red_flags: string[];
  }>(raw);

  if (!parsed) {
    throw new Error('AI 回應無法解析為 JSON，請重試或調整篩選條件');
  }

  const tc = (s: string) => convertToTraditional(s || '');

  return {
    criteria: { industry, region, market_cap: marketCap, growth_profile: growth, notes },
    framework_summary: tc(parsed.framework_summary),
    candidates: (parsed.candidates || []).map((c) => ({
      category: tc(c.category),
      rationale: tc(c.rationale),
      example_companies: (c.example_companies || []).map(tc),
      due_diligence_checklist: (c.due_diligence_checklist || []).map(tc),
    })),
    red_flags: (parsed.red_flags || []).map(tc),
    disclaimer: STOCK_DISCLAIMER,
  };
}

// ═══════════════════════════════════════════
// 進階：個股觀點（AI 主觀分析，明確標註為觀點而非建議）
// ═══════════════════════════════════════════

export interface StockOpinionRequest {
  company: string;
  ticker?: string;
  region?: string;
}

export interface StockOpinionResult {
  company: string;
  ticker: string;
  region: string;
  business_model: string;
  moat: { factor: string; strength: 'strong' | 'medium' | 'weak'; note: string }[];
  financial_focus: string[];
  bull_case: string;
  bear_case: string;
  valuation_framework: string;
  watch_indicators: string[];
  // 進階五項
  target_price: { low: number | null; mid: number | null; high: number | null; basis: string };
  rating: { call: 'buy' | 'hold' | 'sell'; confidence: 'low' | 'medium' | 'high'; horizon: string; note: string };
  return_scenarios: { bear: string; base: string; bull: string; assumption: string };
  financial_summary: { item: string; value: string; period: string; note: string }[];
  market_direction: { direction: 'up' | 'down' | 'sideways'; horizon: string; confidence: 'low' | 'medium' | 'high'; reasoning: string };
  data_freshness_note: string;
  current_price?: { price: number; as_of: string; currency: string } | null;
  disclaimer: string;
}

async function fetchAnchorPrice(ticker: string): Promise<{ price: number; asOf: string; currency: string } | null> {
  const t = ticker.trim();
  if (!t) return null;
  const stockId = t.replace(/\.tw$/i, '');
  if (/^\d{4,6}$/.test(stockId)) {
    try {
      const rows = await fetchTaiwanStockPrice(stockId, 30);
      const last = rows[rows.length - 1];
      if (last && Number.isFinite(last.close) && last.close > 0) {
        return { price: last.close, asOf: last.date, currency: 'TWD' };
      }
    } catch {}
    return null;
  }
  const usSym = t.replace(/\.us$/i, '').toUpperCase();
  if (/^[A-Z\.\-]{1,8}$/.test(usSym)) {
    try {
      const q = await fmpQuote(usSym);
      if (q && Number.isFinite(q.price) && q.price > 0) {
        const asOf = new Date().toISOString().slice(0, 10);
        return { price: q.price, asOf, currency: 'USD' };
      }
    } catch {}
  }
  return null;
}

export async function generateStockOpinion(
  req: StockOpinionRequest
): Promise<StockOpinionResult> {
  const company = req.company.trim();
  if (!company) {
    throw new Error('company 為必填欄位');
  }
  const ticker = (req.ticker || '').trim();
  const region = req.region || '台股 / 美股';

  const anchor = await fetchAnchorPrice(ticker);
  const anchorBlock = anchor
    ? `\n【現價錨點（請務必以此為基準推算 target_price，不要用你訓練資料中的舊價）】\n最新收盤價：${anchor.price} ${anchor.currency}（截至 ${anchor.asOf}）\ntarget_price.low/mid/high 應該以此價格為中心、依估值情境上下調整，**不要回傳低於這個價格 50% 以上的數字**，除非你明確指出該股經歷重大跌價事件。\n`
    : '';

  const prompt = `請以資深個股分析師身分，針對下列公司給出完整的研究觀點。
使用者是有經驗的個人投資者，會自行判斷。請給出具體數字，不要含糊。

公司：${company}${ticker ? `（代碼：${ticker}）` : ''}
市場：${region}
${anchorBlock}

請只輸出以下 JSON（所有數字以當地貨幣計價）：
{
  "business_model": "120 字內描述商業模式與營收來源",
  "moat": [
    { "factor": "護城河因子（規模/網路效應/轉換成本/品牌/專利/特許）",
      "strength": "strong | medium | weak",
      "note": "20 字內補充" }
  ],
  "financial_focus": ["檢視財報時應重點觀察的項目 1", "項目 2", "項目 3", "項目 4"],
  "bull_case": "100 字內，看多方論述的核心邏輯",
  "bear_case": "100 字內，看空方論述的核心邏輯",
  "valuation_framework": "100 字內，估值方法 + 合理區間（如 PEG/PE/DCF 與背後假設）",
  "watch_indicators": ["可量化追蹤指標 1", "指標 2", "指標 3"],

  "target_price": {
    "low": 給一個你覺得的悲觀情境合理價（數字，無單位用區域貨幣）,
    "mid": 基本情境合理價,
    "high": 樂觀情境合理價,
    "basis": "60 字內：以何種估值方法 + 哪個假設推算（例：以 PE 18x × 預估 EPS 50 = 900）"
  },

  "rating": {
    "call": "buy | hold | sell",
    "confidence": "low | medium | high",
    "horizon": "適用的時間區間（例：未來 6-12 個月）",
    "note": "40 字內：為什麼是這個評等"
  },

  "return_scenarios": {
    "bear": "悲觀情境的預期年化報酬區間，例：-25% 至 -10%（不是保證，是依目前估值與假設推算）",
    "base": "基本情境的預期年化報酬區間，例：5% 至 15%",
    "bull": "樂觀情境的預期年化報酬區間，例：30% 至 50%",
    "assumption": "60 字內：三情境背後的核心假設差異（產業景氣、客戶集中度、政策風險等）"
  },

  "financial_summary": [
    { "item": "營收（最新年度）", "value": "你記憶中的數字", "period": "FY2023 等", "note": "需查證 / 我訓練截止點" },
    { "item": "毛利率", "value": "%", "period": "...", "note": "..." },
    { "item": "淨利率", "value": "%", "period": "...", "note": "..." },
    { "item": "ROE", "value": "%", "period": "...", "note": "..." },
    { "item": "本益比（當時）", "value": "x", "period": "...", "note": "..." }
  ],

  "market_direction": {
    "direction": "up | down | sideways",
    "horizon": "未來時間區間（例：未來 3 個月 / 未來 1 年）",
    "confidence": "low | medium | high",
    "reasoning": "100 字內：基於哪些催化劑 / 風險的方向性判斷（不是預測準確值）"
  },

  "data_freshness_note": "100 字內：你訓練資料的大致截止時間 + 哪些數字可能已經過時 + 應該優先查證哪些公開資料來源（例：公司財報、月營收、法說會逐字稿）"
}

moat 給 3 至 5 項；financial_summary 給 5 至 8 項。
重點：給具體數字，但每個數字旁邊用 note 欄位明確標註「需查證 / 大略記憶值 / 訓練截止 OOOO 年」。
return_scenarios 是「依當前估值與假設推算」的情境，**絕對不要**寫成「保證」「必定」「鎖定」這類字眼。
target_price 給數字（low/mid/high）讓使用者一眼看得到，無法給時填 null。`;

  const raw = await callMiniMax(prompt, 8192);
  const parsed = extractJson<{
    business_model: string;
    moat: { factor: string; strength: 'strong' | 'medium' | 'weak'; note: string }[];
    financial_focus: string[];
    bull_case: string;
    bear_case: string;
    valuation_framework: string;
    watch_indicators: string[];
    target_price?: { low: number | null; mid: number | null; high: number | null; basis: string };
    rating?: { call: string; confidence: string; horizon: string; note: string };
    return_scenarios?: { bear: string; base: string; bull: string; assumption: string };
    financial_summary?: { item: string; value: string; period: string; note: string }[];
    market_direction?: { direction: string; horizon: string; confidence: string; reasoning: string };
    data_freshness_note?: string;
  }>(raw);

  if (!parsed) {
    throw new Error('AI 回應無法解析為 JSON，請重試');
  }

  const tc = (s: string) => convertToTraditional(s || '');
  const validStrength = (s: string): 'strong' | 'medium' | 'weak' =>
    s === 'strong' || s === 'medium' || s === 'weak' ? s : 'medium';
  const validCall = (s: string): 'buy' | 'hold' | 'sell' =>
    s === 'buy' || s === 'hold' || s === 'sell' ? s : 'hold';
  const validConfidence = (s: string): 'low' | 'medium' | 'high' =>
    s === 'low' || s === 'medium' || s === 'high' ? s : 'medium';
  const validDirection = (s: string): 'up' | 'down' | 'sideways' =>
    s === 'up' || s === 'down' || s === 'sideways' ? s : 'sideways';
  const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  return {
    company,
    ticker,
    region,
    business_model: tc(parsed.business_model),
    moat: (parsed.moat || []).map((m) => ({
      factor: tc(m.factor),
      strength: validStrength(m.strength),
      note: tc(m.note),
    })),
    financial_focus: (parsed.financial_focus || []).map(tc),
    bull_case: tc(parsed.bull_case),
    bear_case: tc(parsed.bear_case),
    valuation_framework: tc(parsed.valuation_framework),
    watch_indicators: (parsed.watch_indicators || []).map(tc),
    target_price: {
      low: numOrNull(parsed.target_price?.low),
      mid: numOrNull(parsed.target_price?.mid),
      high: numOrNull(parsed.target_price?.high),
      basis: tc(parsed.target_price?.basis || ''),
    },
    rating: {
      call: validCall(parsed.rating?.call || 'hold'),
      confidence: validConfidence(parsed.rating?.confidence || 'medium'),
      horizon: tc(parsed.rating?.horizon || ''),
      note: tc(parsed.rating?.note || ''),
    },
    return_scenarios: {
      bear: tc(parsed.return_scenarios?.bear || ''),
      base: tc(parsed.return_scenarios?.base || ''),
      bull: tc(parsed.return_scenarios?.bull || ''),
      assumption: tc(parsed.return_scenarios?.assumption || ''),
    },
    financial_summary: (parsed.financial_summary || []).map((f) => ({
      item: tc(f.item),
      value: tc(f.value),
      period: tc(f.period),
      note: tc(f.note),
    })),
    market_direction: {
      direction: validDirection(parsed.market_direction?.direction || 'sideways'),
      horizon: tc(parsed.market_direction?.horizon || ''),
      confidence: validConfidence(parsed.market_direction?.confidence || 'medium'),
      reasoning: tc(parsed.market_direction?.reasoning || ''),
    },
    data_freshness_note: tc(parsed.data_freshness_note || ''),
    current_price: anchor ? { price: anchor.price, as_of: anchor.asOf, currency: anchor.currency } : null,
    disclaimer: STOCK_DISCLAIMER,
  };
}

// ═══════════════════════════════════════════
// 進階：同業比較（提供相對視角，幫使用者了解該公司在同業中的相對位置）
// ═══════════════════════════════════════════

export interface PeerComparisonRequest {
  company: string;
  ticker?: string;
  region?: string;
}

export interface PeerInfo {
  name: string;
  ticker: string;
  similarity: string;
  differentiation: string;
}

export interface PeerDimension {
  dimension: string;
  why_matters: string;
  relative_view: string;
}

export interface PeerComparisonResult {
  company: string;
  ticker: string;
  region: string;
  peers: PeerInfo[];
  dimensions: PeerDimension[];
  takeaway: string;
  caveats: string[];
  disclaimer: string;
}

export async function comparePeers(req: PeerComparisonRequest): Promise<PeerComparisonResult> {
  const company = req.company.trim();
  if (!company) {
    throw new Error('company 為必填欄位');
  }
  const ticker = (req.ticker || '').trim();
  const region = req.region || '台股 / 美股';

  const prompt = `請以資深個股分析師身分，針對下列公司產出「同業比較」並給出哪家相對較有 edge 的明確看法。

- 列出 3 至 5 個真正可比的同業（同產業、同商業模式類別）
- 每個同業說明「為何可比」與「主要差異」
- 用 4 至 5 個比較維度（例：規模、獲利能力、成長動能、估值、風險集中度）
- 每個維度可以給相對位置 + 大略數字區間（標註「需查證」），takeaway 可以說明哪家相對較吸引你
- 對任何具體財報數字標註「需自行查證」與訓練資料截止點

主公司：${company}${ticker ? `（代碼：${ticker}）` : ''}
市場：${region}

請只輸出以下 JSON：
{
  "peers": [
    {
      "name": "同業公司名稱",
      "ticker": "代碼（如知道）",
      "similarity": "30 字內，為何可比",
      "differentiation": "30 字內，主要差異"
    }
  ],
  "dimensions": [
    {
      "dimension": "比較維度名稱（例：規模、獲利能力、成長動能、估值、風險）",
      "why_matters": "20 字內，為何此維度重要",
      "relative_view": "60 字內，主公司在此維度與同業相比的相對位置（敘述式，不寫具體數字）"
    }
  ],
  "takeaway": "120 字內，給出明確的相對偏好（哪家較有 edge / 哪家較貴）與你的理由",
  "caveats": ["此分析的限制 1", "限制 2", "限制 3"]
}

peers 給 3 至 5 個，dimensions 給 4 至 5 個。caveats 至少給 2 項提醒（例如 AI 不掌握即時財務、產業變化快、需自行查證）。`;

  const raw = await callMiniMax(prompt, 4096);
  const parsed = extractJson<{
    peers: PeerInfo[];
    dimensions: PeerDimension[];
    takeaway: string;
    caveats: string[];
  }>(raw);

  if (!parsed) {
    throw new Error('AI 回應無法解析為 JSON，請重試');
  }

  const tc = (s: string) => convertToTraditional(s || '');

  return {
    company,
    ticker,
    region,
    peers: (parsed.peers || []).map((p) => ({
      name: tc(p.name),
      ticker: tc(p.ticker || ''),
      similarity: tc(p.similarity),
      differentiation: tc(p.differentiation),
    })),
    dimensions: (parsed.dimensions || []).map((d) => ({
      dimension: tc(d.dimension),
      why_matters: tc(d.why_matters),
      relative_view: tc(d.relative_view),
    })),
    takeaway: tc(parsed.takeaway),
    caveats: (parsed.caveats || []).map(tc),
    disclaimer: STOCK_DISCLAIMER,
  };
}

// ═══════════════════════════════════════════
// 進階：策略回測框架（AI 規劃如何回測，不執行回測）
// ═══════════════════════════════════════════

export interface BacktestPlanRequest {
  strategy: string;
  market?: string;
  period?: string;
}

export interface BacktestPlanResult {
  strategy: string;
  market: string;
  period: string;
  signal_definition: string;
  entry_rules: string[];
  exit_rules: string[];
  position_sizing: string;
  metrics_to_track: { metric: string; meaning: string }[];
  common_biases: { bias: string; mitigation: string }[];
  data_requirements: string[];
  disclaimer: string;
}

export async function generateBacktestPlan(
  req: BacktestPlanRequest
): Promise<BacktestPlanResult> {
  const strategy = req.strategy.trim();
  if (!strategy) {
    throw new Error('strategy 為必填欄位');
  }
  const market = req.market || '台股 / 美股';
  const period = req.period || '近 10 年';

  const prompt = `請以量化研究員身分，將下列策略描述轉成可執行的回測計畫。
這是教學用框架，不執行實際回測，也不保證策略有效。

策略描述：${strategy}
市場：${market}
觀察期間：${period}

請只輸出以下 JSON：
{
  "signal_definition": "60 字內，將策略轉化為明確訊號定義（哪些變數、用什麼閾值）",
  "entry_rules": ["進場規則 1（具體可程式化）", "規則 2", "規則 3"],
  "exit_rules": ["出場規則 1（停利、停損、訊號反轉）", "規則 2", "規則 3"],
  "position_sizing": "40 字內，部位大小規則（例：等權、波動度倒數、Kelly）",
  "metrics_to_track": [
    { "metric": "Sharpe Ratio", "meaning": "風險調整後報酬" },
    { "metric": "Max Drawdown", "meaning": "最大回撤" },
    { "metric": "Win Rate", "meaning": "勝率" },
    { "metric": "Profit Factor", "meaning": "獲利因子" }
  ],
  "common_biases": [
    { "bias": "回測常見偏誤名稱（例：Lookahead Bias、Survivorship Bias、Overfitting）",
      "mitigation": "如何避免" }
  ],
  "data_requirements": ["需要的資料 1（例：日線開高低收量）", "資料 2"]
}

common_biases 至少給 3 項。`;

  const raw = await callMiniMax(prompt, 4096);
  const parsed = extractJson<{
    signal_definition: string;
    entry_rules: string[];
    exit_rules: string[];
    position_sizing: string;
    metrics_to_track: { metric: string; meaning: string }[];
    common_biases: { bias: string; mitigation: string }[];
    data_requirements: string[];
  }>(raw);

  if (!parsed) {
    throw new Error('AI 回應無法解析為 JSON，請重試');
  }

  const tc = (s: string) => convertToTraditional(s || '');

  return {
    strategy,
    market,
    period,
    signal_definition: tc(parsed.signal_definition),
    entry_rules: (parsed.entry_rules || []).map(tc),
    exit_rules: (parsed.exit_rules || []).map(tc),
    position_sizing: tc(parsed.position_sizing),
    metrics_to_track: (parsed.metrics_to_track || []).map((m) => ({
      metric: tc(m.metric),
      meaning: tc(m.meaning),
    })),
    common_biases: (parsed.common_biases || []).map((b) => ({
      bias: tc(b.bias),
      mitigation: tc(b.mitigation),
    })),
    data_requirements: (parsed.data_requirements || []).map(tc),
    disclaimer: STOCK_DISCLAIMER,
  };
}

import axios from 'axios';
import { Post, Draft, Workspace, ScheduledJob, SearchParams, RankingResult } from '../types';

const API_BASE = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : '/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 180000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('auth_token');
      window.location.href = '/login';
    }
    const message = error.response?.data?.error || error.message || 'An unexpected error occurred';
    console.error('API Error:', message, error.response?.status);
    return Promise.reject(new Error(message));
  }
);

// Search
export async function searchPosts(params: SearchParams): Promise<{ results: RankingResult[]; total: number }> {
  const response = await api.post<{ results: RankingResult[]; total: number; success: boolean }>('/search', params);
  return response.data;
}

export async function updatePost(postId: string, postText: string): Promise<{ post: Post }> {
  const response = await api.patch<{ post: Post; success: boolean }>(`/posts/${postId}`, { post_text: postText });
  return response.data;
}

// Drafts
export async function generateDrafts(
  postId: string,
  postText: string,
  style: string,
  brandVoice: string,
  workspaceId: string,
  length: string = 'medium',
  emojiEnabled: boolean = false,
  postingLogic: string = '擬人幽默',
  replyNote: string = ''
): Promise<{ drafts: Array<{ draft_text: string; style: string; similarity_score: number; risk_warnings: string[] }>; count: number }> {
  const response = await api.post('/generate-drafts', {
    post_id: postId,
    post_text: postText,
    style,
    brand_voice: brandVoice,
    length,
    emoji_enabled: emojiEnabled,
    workspace_id: workspaceId,
    posting_logic: postingLogic,
    reply_note: replyNote,
  });
  return response.data;
}

export async function approveDraft(draftId: string): Promise<{ draft: Draft }> {
  const response = await api.post<{ draft: Draft; success: boolean }>('/approve-draft', { draft_id: draftId });
  return response.data;
}

export async function getDraftsForPost(postId: string): Promise<{ drafts: Draft[] }> {
  const response = await api.get<{ drafts: Draft[]; success: boolean }>(`/drafts/${postId}`);
  return response.data;
}

// Queue
export async function getQueue(workspaceId: string): Promise<{ queue: Post[]; count: number }> {
  const response = await api.get<{ queue: Post[]; count: number; success: boolean }>('/queue', {
    params: { workspace_id: workspaceId },
  });
  return response.data;
}

export async function addToQueue(postId: string): Promise<{ post: Post }> {
  const response = await api.post<{ post: Post; success: boolean }>('/queue/add', { post_id: postId });
  return response.data;
}

export async function skipPost(postId: string): Promise<{ post: Post }> {
  const response = await api.post<{ post: Post; success: boolean }>(`/queue/skip/${postId}`);
  return response.data;
}

export async function approveAll(workspaceId: string): Promise<{ approved: number }> {
  const response = await api.post<{ approved: number; success: boolean }>('/queue/approve-all', { workspace_id: workspaceId });
  return response.data;
}

export async function clearQueue(workspaceId: string): Promise<{ cleared: number }> {
  const response = await api.post<{ cleared: number; success: boolean }>('/queue/clear', { workspace_id: workspaceId });
  return response.data;
}

export async function getSentPosts(workspaceId: string): Promise<{ sent: Post[]; count: number }> {
  const response = await api.get<{ sent: Post[]; count: number; success: boolean }>(`/queue/sent?workspace_id=${workspaceId}`);
  return response.data;
}

export interface FollowedRecord {
  id: string;
  post_id: string;
  executed_at: string;
  author_handle: string;
  post_url: string;
  post_text: string;
}

export async function getFollowedAccounts(workspaceId: string): Promise<{ followed: FollowedRecord[]; count: number }> {
  const response = await api.get<{ followed: FollowedRecord[]; count: number; success: boolean }>(`/queue/followed?workspace_id=${workspaceId}`);
  return response.data;
}

export async function clearSentPosts(workspaceId: string): Promise<{ cleared: number }> {
  const response = await api.post<{ cleared: number; success: boolean }>('/queue/sent/clear', { workspace_id: workspaceId });
  return response.data;
}

export async function batchFollow(postIds: string[]): Promise<{ updated: number }> {
  const response = await api.post<{ updated: number; success: boolean }>('/queue/batch-follow', { post_ids: postIds });
  return response.data;
}

// Execute (Computer Use)
export interface ExecutionSession {
  status: 'idle' | 'opening' | 'ready' | 'confirmed' | 'cancelled' | 'error';
  postId: string;
  draftId: string | null;
  postUrl: string;
  draftText: string;
  startedAt: string;
  error?: string;
  followLocated?: boolean;
  actionType?: 'follow' | 'comment' | 'both';
  authorHandle?: string;
}

export async function getExecutionStatus(): Promise<{ session: ExecutionSession | null }> {
  const response = await api.get<{ session: ExecutionSession | null; success: boolean }>('/execute/status');
  return response.data;
}

export async function startExecution(postId: string, draftId: string): Promise<{ session: ExecutionSession }> {
  const response = await api.post<{ session: ExecutionSession; success: boolean }>('/execute/start', {
    post_id: postId,
    draft_id: draftId,
  });
  return response.data;
}

export async function confirmExecution(): Promise<{ post_id: string; status: string }> {
  const response = await api.post<{ post_id: string; status: string; success: boolean }>('/execute/confirm');
  return response.data;
}

export async function cancelExecution(): Promise<void> {
  await api.post('/execute/cancel');
}

export async function directReply(postId: string, draftId: string, draftText?: string): Promise<{ success: boolean; error?: string; post_id: string }> {
  const response = await api.post('/execute/reply-direct', { post_id: postId, draft_id: draftId, draft_text: draftText });
  return response.data;
}

// Radar (追互追雷達)
export type RadarActionType = 'follow' | 'comment' | 'both';

export async function startRadarExecution(
  postId: string,
  draftId: string | null,
  actionType: RadarActionType,
  authorHandle: string,
  draftText?: string
): Promise<{ session: ExecutionSession }> {
  const response = await api.post<{ session: ExecutionSession; success: boolean }>('/radar/execute/start', {
    post_id: postId,
    draft_id: draftId,
    action_type: actionType,
    author_handle: authorHandle,
    draft_text: draftText || '',
  });
  return response.data;
}

export async function confirmRadarExecution(): Promise<{ post_id: string; action_type: string }> {
  const response = await api.post<{ post_id: string; action_type: string; success: boolean }>('/radar/execute/confirm');
  return response.data;
}

export async function cancelRadarExecution(): Promise<void> {
  await api.post('/radar/execute/cancel');
}

export async function getRadarExecutionStatus(): Promise<{ session: ExecutionSession | null }> {
  const response = await api.get<{ session: ExecutionSession | null; success: boolean }>('/radar/execute/status');
  return response.data;
}

export async function radarExecuteDirect(
  postId: string,
  actionType: RadarActionType,
  authorHandle: string,
  draftText?: string
): Promise<{ success: boolean; error?: string; post_id: string; action_type: string }> {
  const response = await api.post('/radar/execute-direct', {
    post_id: postId,
    action_type: actionType,
    author_handle: authorHandle,
    draft_text: draftText || '',
  });
  return response.data;
}

// Workspaces
export async function createWorkspace(
  name: string,
  brandVoice: string,
  keywords?: string[]
): Promise<{ workspace: Workspace }> {
  const response = await api.post<{ workspace: Workspace; success: boolean }>('/workspace/create', {
    name,
    brand_voice: brandVoice,
    keywords,
  });
  return response.data;
}

export async function listWorkspaces(): Promise<{ workspaces: Workspace[] }> {
  const response = await api.get<{ workspaces: Workspace[]; success: boolean }>('/workspace/list');
  return response.data;
}

export async function switchWorkspace(id: string): Promise<{
  workspace: Workspace;
  keywords: Array<{ id: string; keyword: string; weight: number }>;
  stats: { total_posts: string; posts_in_queue: string; approved_drafts: string };
}> {
  const response = await api.post('/workspace/switch', { id });
  return response.data;
}

export async function getWorkspaceKeywords(workspaceId: string) {
  const response = await api.get(`/workspace/${workspaceId}/keywords`);
  return response.data;
}

export async function addKeyword(workspaceId: string, keyword: string, weight?: number) {
  const response = await api.post(`/workspace/${workspaceId}/keywords`, { keyword, weight });
  return response.data;
}

export async function removeKeyword(workspaceId: string, keywordId: string) {
  const response = await api.delete(`/workspace/${workspaceId}/keywords/${keywordId}`);
  return response.data;
}

// Scheduler
export async function createScheduledJob(job: {
  workspace_id: string;
  name: string;
  job_type: 'search' | 'score' | 'draft';
  cron_expression: string;
  config?: Record<string, unknown>;
}): Promise<{ job: ScheduledJob }> {
  const response = await api.post<{ job: ScheduledJob; success: boolean }>('/scheduler/create', job);
  return response.data;
}

export async function listScheduledJobs(workspaceId?: string): Promise<{ jobs: ScheduledJob[] }> {
  const response = await api.get<{ jobs: ScheduledJob[]; success: boolean }>('/scheduler/list', {
    params: workspaceId ? { workspace_id: workspaceId } : {},
  });
  return response.data;
}

export async function toggleScheduledJob(jobId: string, enabled: boolean): Promise<{ job: ScheduledJob }> {
  const response = await api.post<{ job: ScheduledJob; success: boolean }>(`/scheduler/toggle/${jobId}`, { enabled });
  return response.data;
}

export async function checkHealth(): Promise<{ status: string }> {
  const response = await api.get<{ status: string }>('/health');
  return response.data;
}

// Auth — Threads 多帳號管理
export interface AccountInfo {
  id: string;
  name: string;
  username: string;
  is_active: boolean;
  created_at: string;
}

export async function getAuthStatus(): Promise<{ logged_in: boolean; active_account: Pick<AccountInfo, 'id' | 'name' | 'username'> | null }> {
  const response = await api.get('/auth/status');
  return response.data;
}

export async function getAccounts(): Promise<{ accounts: AccountInfo[] }> {
  const response = await api.get('/auth/accounts');
  return response.data;
}

export async function addAccount(name: string, cookies: string): Promise<{ success: boolean; account: AccountInfo }> {
  const response = await api.post('/auth/accounts', { name, cookies });
  return response.data;
}

export async function updateAccountCookies(id: string, cookies: string): Promise<{ success: boolean; account: AccountInfo }> {
  const response = await api.patch(`/auth/accounts/${id}`, { cookies });
  return response.data;
}

export async function deleteAccount(id: string): Promise<{ success: boolean }> {
  const response = await api.delete(`/auth/accounts/${id}`);
  return response.data;
}

export async function switchAccount(id: string): Promise<{ success: boolean; account: AccountInfo }> {
  const response = await api.post(`/auth/accounts/${id}/switch`);
  return response.data;
}

export async function logoutThreads(): Promise<{ success: boolean; message: string }> {
  const response = await api.post<{ success: boolean; message: string }>('/auth/logout');
  return response.data;
}

// Legacy compat
export async function saveCookies(cookies: string): Promise<{ success: boolean; message: string }> {
  return { success: false, message: '請使用新的帳號管理功能' };
}

// ═══════════════════════════════════════════
// Auto-Post (Publisher) API
// ═══════════════════════════════════════════

export interface PublisherAccount {
  id: string;
  workspace_id: string;
  threads_user_id: string;
  threads_username: string;
  access_token: string;
  token_expires_at: number;
  profile_picture_url: string;
  is_active: boolean;
  created_at: string;
}

export interface BrandProfile {
  id: string;
  workspace_id: string;
  publisher_account_id?: string;
  profile_mode: 'brand' | 'persona';
  brand_name: string;
  industry: string;
  tone_description: string;
  keywords: string;
  avoid_topics: string;
  target_audience: string;
  writing_directions: string;
  example_post: string;
  posting_notes: string;
  auto_post_mode: 'manual' | 'auto';
  posts_per_day: number;
  agent_enabled: boolean;
  persona_name: string;
  occupation: string;
  personality: string;
  catchphrase: string;
  lifestyle: string;
  personal_background: string;
}

export interface TrendingTopic {
  id: string;
  workspace_id: string;
  source: 'google_trends' | 'ai_generated';
  title: string;
  description: string;
  trend_score: number;
  fetched_at: number;
  created_at: string;
}

export interface AutoDraft {
  id: string;
  workspace_id: string;
  publisher_account_id?: string;
  account_name?: string;
  source_trend: string;
  relevance_score: number;
  angle: string;
  content: string;
  risk_level: 'low' | 'medium' | 'high';
  audit_notes: string;
  status: 'pending_review' | 'approved' | 'rejected' | 'published' | 'auto_published';
  threads_post_id: string;
  published_at: number;
  created_at: string;
}

export interface ScheduledPost {
  id: string;
  workspace_id: string;
  publisher_account_id?: string;
  account_name?: string;
  content: string;
  scheduled_at: number;
  status: 'pending' | 'published' | 'failed' | 'cancelled';
  threads_post_id: string;
  published_at: number;
  error_message: string;
  created_at: string;
}

export interface PostHistoryItem {
  id: string;
  workspace_id: string;
  publisher_account_id?: string;
  account_name?: string;
  content: string;
  threads_post_id: string;
  status: 'success' | 'failed';
  error_message: string;
  published_at: number;
  created_at: string;
}

// Publisher Accounts
export async function getPubAccounts(workspaceId: string): Promise<{ accounts: PublisherAccount[] }> {
  const response = await api.get('/pub/accounts', { params: { workspace_id: workspaceId } });
  return response.data;
}

export async function addPubAccount(workspaceId: string, accessToken: string): Promise<{ account: PublisherAccount }> {
  const response = await api.post('/pub/accounts', { workspace_id: workspaceId, access_token: accessToken });
  return response.data;
}

export async function deletePubAccount(id: string): Promise<{ success: boolean }> {
  const response = await api.delete(`/pub/accounts/${id}`);
  return response.data;
}

export async function refreshPubAccountToken(id: string): Promise<{ account: PublisherAccount }> {
  const response = await api.post(`/pub/accounts/${id}/refresh`);
  return response.data;
}

// Brand Profile
export async function suggestBrandProfile(description: string, profileMode: 'brand' | 'persona'): Promise<{ suggestion: Partial<BrandProfile> }> {
  const response = await api.post('/pub/brand-profile/suggest', { description, profile_mode: profileMode });
  return response.data;
}

export async function getBrandProfile(workspaceId: string): Promise<{ profile: BrandProfile | null }> {
  const response = await api.get('/pub/brand-profile', { params: { workspace_id: workspaceId } });
  return response.data;
}

export async function saveBrandProfile(data: Partial<BrandProfile> & { workspace_id: string }): Promise<{ profile: BrandProfile }> {
  const response = await api.post('/pub/brand-profile', data);
  return response.data;
}

// Trending Topics
export async function getTrendingTopics(workspaceId: string): Promise<{ topics: TrendingTopic[] }> {
  const response = await api.get('/pub/trending', { params: { workspace_id: workspaceId } });
  return response.data;
}

export async function fetchTrendingTopics(workspaceId: string): Promise<{ topics: TrendingTopic[]; count: number }> {
  const response = await api.post('/pub/trending/fetch', { workspace_id: workspaceId });
  return response.data;
}

// Compose & Publish
export async function composeWithAI(workspaceId: string, topic: string): Promise<{ content: string; angle: string; risk_level: string; audit_notes: string }> {
  const response = await api.post('/pub/compose', { workspace_id: workspaceId, topic });
  return response.data;
}

export async function publishPost(workspaceId: string, content: string, draftId?: string): Promise<{ success: boolean }> {
  const response = await api.post('/pub/publish', { workspace_id: workspaceId, content, draft_id: draftId });
  return response.data;
}

export async function scheduleAutoDraft(draftId: string, scheduledAt: number, content?: string): Promise<{ success: boolean; scheduled_at: number }> {
  const response = await api.post(`/pub/drafts/${draftId}/schedule`, { scheduled_at: scheduledAt, content });
  return response.data;
}

export async function schedulePost(workspaceId: string, content: string, scheduledAt: number): Promise<{ post: ScheduledPost }> {
  const response = await api.post('/pub/schedule', { workspace_id: workspaceId, content, scheduled_at: scheduledAt });
  return response.data;
}

// Scheduled Posts
export async function getScheduledPosts(workspaceId: string): Promise<{ posts: ScheduledPost[] }> {
  const response = await api.get('/pub/scheduled', { params: { workspace_id: workspaceId } });
  return response.data;
}

export async function cancelScheduledPost(id: string): Promise<{ success: boolean }> {
  const response = await api.delete(`/pub/scheduled/${id}`);
  return response.data;
}

export async function batchSchedulePosts(params: {
  workspace_id: string;
  start_date: string;
  end_date: string;
  posts_per_day: number;
  hour_start: number;
  hour_end: number;
}): Promise<{ message: string; total: number; success: boolean }> {
  const response = await api.post('/pub/schedule/batch', params);
  return response.data;
}

// Post History
export async function getPostHistory(workspaceId: string): Promise<{ history: PostHistoryItem[] }> {
  const response = await api.get('/pub/history', { params: { workspace_id: workspaceId } });
  return response.data;
}

// AI Drafts
export async function getAutoDrafts(workspaceId: string, status?: string): Promise<{ drafts: AutoDraft[] }> {
  const response = await api.get('/pub/drafts', { params: { workspace_id: workspaceId, status } });
  return response.data;
}

export async function publishAutoDraft(draftId: string, content?: string): Promise<{ threads_post_id: string }> {
  const response = await api.post(`/pub/drafts/${draftId}/publish`, { content });
  return response.data;
}

export async function rejectAutoDraft(draftId: string): Promise<{ success: boolean }> {
  const response = await api.post(`/pub/drafts/${draftId}/reject`);
  return response.data;
}

export async function deleteAllAutoDrafts(workspaceId: string): Promise<{ success: boolean }> {
  const response = await api.delete('/pub/drafts', { params: { workspace_id: workspaceId } });
  return response.data;
}

// Agent
export async function runAgent(workspaceId: string, publisherAccountId?: string): Promise<{ message: string }> {
  const response = await api.post('/pub/agent/run', { workspace_id: workspaceId, publisher_account_id: publisherAccountId });
  return response.data;
}

// Dashboard
export async function getPubDashboard(workspaceId: string): Promise<{
  stats: { account_count: number; scheduled_count: number; recent_post_count: number; pending_draft_count: number; active_account: string | null };
  recent_history: PostHistoryItem[];
  accounts: { id: string; name: string; username: string; is_active: boolean }[];
}> {
  const response = await api.get('/pub/dashboard', { params: { workspace_id: workspaceId } });
  return response.data;
}

// ═══════════════════════════════════════════
// Stock Analyzer API（產業研究框架，非投資建議）
// ═══════════════════════════════════════════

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

export interface ScreenerCandidate {
  category: string;
  rationale: string;
  example_companies: string[];
  due_diligence_checklist: string[];
}

export interface ScreenerResult {
  criteria: {
    industry?: string;
    region?: string;
    market_cap?: 'small' | 'mid' | 'large' | 'any';
    growth_profile?: 'high_growth' | 'stable' | 'turnaround' | 'any';
    notes?: string;
  };
  framework_summary: string;
  candidates: ScreenerCandidate[];
  red_flags: string[];
  disclaimer: string;
}

export async function analyzeIndustry(params: {
  industry: string;
  region?: string;
  horizon_years?: number;
}): Promise<{ result: IndustryAnalysisResult }> {
  const response = await api.post<{ result: IndustryAnalysisResult; success: boolean }>(
    '/stocks/industry-analysis',
    params
  );
  return response.data;
}

export async function screenStocks(params: {
  industry?: string;
  region?: string;
  market_cap?: 'small' | 'mid' | 'large' | 'any';
  growth_profile?: 'high_growth' | 'stable' | 'turnaround' | 'any';
  notes?: string;
}): Promise<{ result: ScreenerResult }> {
  const response = await api.post<{ result: ScreenerResult; success: boolean }>(
    '/stocks/screen',
    params
  );
  return response.data;
}

export async function getStockDisclaimer(): Promise<{ disclaimer: string }> {
  const response = await api.get<{ disclaimer: string }>('/stocks/disclaimer');
  return response.data;
}

// ─── 進階：個股觀點 / 回測框架 / 技術指標 ───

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
  target_price: { low: number | null; mid: number | null; high: number | null; basis: string };
  rating: { call: 'buy' | 'hold' | 'sell'; confidence: 'low' | 'medium' | 'high'; horizon: string; note: string };
  return_scenarios: { bear: string; base: string; bull: string; assumption: string };
  financial_summary: { item: string; value: string; period: string; note: string }[];
  market_direction: { direction: 'up' | 'down' | 'sideways'; horizon: string; confidence: 'low' | 'medium' | 'high'; reasoning: string };
  data_freshness_note: string;
  current_price?: { price: number; as_of: string; currency: string } | null;
  disclaimer: string;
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

export async function getPeerComparison(params: {
  company: string;
  ticker?: string;
  region?: string;
}): Promise<{ result: PeerComparisonResult }> {
  const response = await api.post<{ result: PeerComparisonResult; success: boolean }>(
    '/stocks/peer-comparison',
    params
  );
  return response.data;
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

export interface TechnicalIndicatorResult {
  count: number;
  date_range: { start: string; end: string };
  ma: { ma5: (number | null)[]; ma20: (number | null)[]; ma60: (number | null)[] };
  rsi14: (number | null)[];
  macd: {
    macd_line: (number | null)[];
    signal_line: (number | null)[];
    histogram: (number | null)[];
  };
  closes: number[];
  volumes: (number | null)[];
  dates: string[];
  observations: string[];
}

export async function getStockOpinion(params: {
  company: string;
  ticker?: string;
  region?: string;
}): Promise<{ result: StockOpinionResult }> {
  const response = await api.post<{ result: StockOpinionResult; success: boolean }>(
    '/stocks/opinion',
    params
  );
  return response.data;
}

export async function getBacktestPlan(params: {
  strategy: string;
  market?: string;
  period?: string;
}): Promise<{ result: BacktestPlanResult }> {
  const response = await api.post<{ result: BacktestPlanResult; success: boolean }>(
    '/stocks/backtest-plan',
    params
  );
  return response.data;
}

export interface FinMindSummary {
  stock_id: string;
  stock_name: string;
  industry_category: string;
  latest_close: { date: string; close: number; volume: number } | null;
  recent_revenue: Array<{ date: string; revenue: number; revenue_yoy: number | null }>;
  key_financials: Array<{
    date: string;
    period: string;
    items: Record<string, number>;
  }>;
  data_source: 'finmind';
  fetched_at: string;
}

export async function getFinMindSummary(ticker: string): Promise<{ summary: FinMindSummary }> {
  const response = await api.get<{ summary: FinMindSummary; success: boolean }>(
    '/stocks/finmind/summary',
    { params: { ticker } }
  );
  return response.data;
}

export interface USStockSummary {
  symbol: string;
  company_name: string;
  exchange: string;
  industry: string;
  sector: string;
  latest: {
    price: number;
    change_pct: number;
    volume: number;
    year_high: number;
    year_low: number;
    market_cap: number;
    avg_50: number;
    avg_200: number;
  } | null;
  quarterly_income: Array<{
    period: string;
    date: string;
    revenue: number;
    gross_profit: number;
    operating_income: number;
    net_income: number;
    eps: number;
  }>;
  annual_metrics: Array<{
    fiscal_year: string;
    market_cap: number;
    pe: number | null;
    roe: number | null;
    gross_margin: number | null;
    net_margin: number | null;
    debt_to_equity: number | null;
  }>;
  data_source: 'fmp';
  fetched_at: string;
}

export async function getFmpSummary(ticker: string): Promise<{ summary: USStockSummary }> {
  const response = await api.get<{ summary: USStockSummary; success: boolean }>(
    '/stocks/fmp/summary',
    { params: { ticker } }
  );
  return response.data;
}

// ─── 量化策略 ───
export interface MomentumRow {
  ticker: string;
  symbol: string;
  name?: string;
  market: 'tw' | 'us' | 'unknown';
  latest_date: string | null;
  latest_close: number | null;
  return_1m: number | null;
  return_3m: number | null;
  return_6m: number | null;
  return_ytd: number | null;
  error?: string;
}

export async function getMomentumRanking(tickers: string[]): Promise<{ rows: MomentumRow[] }> {
  const response = await api.post<{ rows: MomentumRow[]; success: boolean }>(
    '/stocks/momentum',
    { tickers }
  );
  return response.data;
}

export interface PairAnalysis {
  ticker_a: string;
  ticker_b: string;
  symbol_a: string;
  symbol_b: string;
  days: number;
  count: number;
  correlation: number | null;
  hedge_ratio: number | null;
  intercept: number | null;
  spread_mean: number;
  spread_std: number;
  spread_zscore_now: number | null;
  signal: 'long_a_short_b' | 'short_a_long_b' | 'neutral';
  series: { date: string; close_a: number; close_b: number; spread: number; zscore: number }[];
  error?: string;
}

export async function getPairAnalysis(
  tickerA: string,
  tickerB: string,
  days = 365
): Promise<{ result: PairAnalysis }> {
  const response = await api.post<{ result: PairAnalysis; success: boolean }>(
    '/stocks/pair-analysis',
    { ticker_a: tickerA, ticker_b: tickerB, days }
  );
  return response.data;
}

// ─── 潛力股雷達 ───
export interface UniverseInfo {
  key: string;
  label: string;
  count: number;
}

export async function getUniverses(): Promise<{ universes: UniverseInfo[] }> {
  const response = await api.get<{ universes: UniverseInfo[]; success: boolean }>('/stocks/universes');
  return response.data;
}

export type DiscoverMode = 'revenue_growth' | 'price_momentum' | 'dual' | 'mean_reversion';

export interface DiscoverRow {
  ticker: string;
  name?: string;
  industry?: string;
  forecast?: {
    expected_pct: number;
    low_pct: number;
    high_pct: number;
    confidence: 'low' | 'medium' | 'high';
    rationale: string;
  };
  market: 'tw' | 'us' | 'unknown';
  latest_close: number | null;
  return_3m: number | null;
  return_6m: number | null;
  revenue_yoy_latest: number | null;
  revenue_yoy_3m: number | null;
  positive_yoy_streak: number;
  rsi_14: number | null;
  bb_position: number | null;
  composite_score: number | null;
  passes: boolean;
  error?: string;
}

export interface DiscoverParams {
  universe?: string;
  custom_tickers?: string[];
  mode: DiscoverMode;
  min_yoy?: number;
  min_streak?: number;
  min_price_3m?: number;
  min_price_6m?: number;
}

export interface MacroIndicator {
  symbol: string;
  label: string;
  value: number | null;
  change_pct: number | null;
  status: 'normal' | 'caution' | 'extreme';
  interpretation: string;
}

export interface MacroSnapshot {
  fetched_at: string;
  indicators: MacroIndicator[];
  yield_curve: {
    spread_10y_3m: number | null;
    inverted: boolean;
    interpretation: string;
  };
  overall_risk: 'low' | 'medium' | 'high';
}

export async function getMacroSnapshot(): Promise<{ snapshot: MacroSnapshot }> {
  const response = await api.get<{ snapshot: MacroSnapshot; success: boolean }>('/stocks/macro');
  return response.data;
}

// ─── 財報日曆 ───
export interface UpcomingEvent {
  ticker: string;
  market: 'tw' | 'us';
  type: 'earnings' | 'monthly_revenue';
  date: string;
  days_until: number;
  details: {
    eps_estimated?: number | null;
    revenue_estimated?: number | null;
    note?: string;
  };
}

export async function getUpcomingEvents(tickers: string[], horizonDays = 14): Promise<{
  horizon_days: number;
  count: number;
  events: UpcomingEvent[];
}> {
  const response = await api.post<{
    horizon_days: number;
    count: number;
    events: UpcomingEvent[];
    success: boolean;
  }>('/stocks/upcoming-events', { tickers, horizon_days: horizonDays });
  return response.data;
}

// ─── 產業熱力圖 ───
export interface SectorRow {
  sector_key: string;
  label: string;
  count: number;
  avg_return_30d: number | null;
  top: { ticker: string; name: string; return_30d: number; close: number }[];
  bottom: { ticker: string; name: string; return_30d: number; close: number }[];
}

export async function getSectorHeatmap(): Promise<{ sectors: SectorRow[] }> {
  const response = await api.get<{ sectors: SectorRow[]; success: boolean }>('/stocks/sector-heatmap');
  return response.data;
}

// ─── 簡易回測 ───
export type BacktestStrategy = 'sma_cross' | 'rsi_reversion';

export interface QuickBacktestResult {
  ticker: string;
  strategy: BacktestStrategy;
  params: {
    fast: number;
    slow: number;
    rsi_period: number;
    rsi_buy: number;
    rsi_sell: number;
    days: number;
  };
  count: number;
  date_range: { start: string; end: string };
  equity_curve: { date: string; close: number; equity: number; buy_hold: number; position: 0 | 1 }[];
  trades: { entry_date: string; entry_price: number; exit_date: string; exit_price: number; return_pct: number }[];
  metrics: {
    final_equity: number;
    buy_hold_equity: number;
    total_return_pct: number;
    sharpe_annualized: number | null;
    max_drawdown_pct: number;
    trade_count: number;
    win_rate: number | null;
  };
  error?: string;
}

export async function runQuickBacktest(params: {
  ticker: string;
  strategy: BacktestStrategy;
  fast?: number;
  slow?: number;
  rsi_period?: number;
  rsi_buy?: number;
  rsi_sell?: number;
  days?: number;
}): Promise<{ result: QuickBacktestResult }> {
  const response = await api.post<{ result: QuickBacktestResult; success: boolean }>(
    '/stocks/quick-backtest',
    params
  );
  return response.data;
}

// ─── 綜合評估（合併所有訊號 → 單一評分 + 結論）───
export interface ComprehensiveRow {
  ticker: string;
  name: string | null;
  industry: string | null;
  market: 'tw' | 'us' | 'unknown';
  current_price: number | null;
  return_3m: number | null;
  return_6m: number | null;
  revenue_yoy_3m: number | null;
  positive_yoy_streak: number;
  rsi_14: number | null;
  momentum_score: number | null;
  forecast_pct: number | null;
  forecast_confidence: 'low' | 'medium' | 'high' | null;
  target_mean: number | null;
  target_low: number | null;
  target_high: number | null;
  analyst_count: number | null;
  gap_pct: number | null;
  composite: number;
  verdict: 'strong_buy' | 'buy' | 'neutral' | 'sell' | 'strong_sell' | 'no_data';
  reasons: string[];
  ptt_mentions?: number;
  ptt_push_sum?: number;
  threads_mentions?: number;
  analyst_weighted?: number;
  analyst_target_consensus?: number | null;
  target_estimated?: boolean;
  gap_estimated?: boolean;
}

export async function fetchComprehensive(tickers: string[]): Promise<{
  count: number;
  strong_buy: number;
  buy: number;
  neutral: number;
  sell: number;
  strong_sell: number;
  rows: ComprehensiveRow[];
}> {
  const r = await api.post<{
    success: boolean;
    count: number;
    strong_buy: number;
    buy: number;
    neutral: number;
    sell: number;
    strong_sell: number;
    rows: ComprehensiveRow[];
  }>('/stocks/comprehensive', { tickers }, { timeout: 600000 });
  return r.data;
}

// ─── 分析師風向（YouTube top 30 + AI 共識）───
export interface AnalystInsights {
  generatedAt: string;
  videoCount: number;
  digestedCount: number;
  market_consensus: {
    up: number;
    down: number;
    sideways: number;
    verdict: 'bullish' | 'bearish' | 'mixed';
    notes: string[];
  };
  top_picks: {
    ticker: string;
    name: string;
    weighted_mentions: number;
    raw_mentions: number;
    target_prices: number[];
    target_consensus: number | null;
    stance_buy: number;
    stance_sell: number;
    one_liner: string;
    ptt_mentions?: number;
    ptt_push_sum?: number;
  }[];
  ptt_meta?: {
    article_count: number;
    generated_at: string;
  };
  videos: {
    videoId: string;
    title: string;
    channel: string;
    publishedAt: string;
    viewCount: number;
    weight: number;
    url: string;
    has_digest: boolean;
  }[];
}

export async function fetchAnalystInsights(refresh = false): Promise<AnalystInsights> {
  const r = await api.get<{ success: boolean } & AnalystInsights>(
    `/stocks/analyst-insights${refresh ? '?refresh=1' : ''}`,
    { timeout: 600000 }
  );
  return r.data;
}

export async function fetchCachedAnalystInsights(): Promise<{ has_cache: boolean; data: AnalystInsights | null }> {
  const r = await api.get<{ success: boolean; has_cache: boolean; data: AnalystInsights | null }>(
    '/stocks/analyst-insights/cached'
  );
  return { has_cache: r.data.has_cache, data: r.data.data };
}

// ─── Threads 台股輿情 ───
export interface ThreadsPost {
  username: string;
  content: string;
  postUrl: string;
  likeCount?: number;
  publishedAt?: string;
  tickers: string[];
}
export interface ThreadsSentiment {
  generatedAt: string;
  query: string;
  postCount: number;
  hotTickers: { ticker: string; mentions: number; engagementSum: number; samples: string[] }[];
  posts: ThreadsPost[];
}
export async function fetchThreadsSentiment(refresh = false): Promise<ThreadsSentiment> {
  const r = await api.get<{ success: boolean } & ThreadsSentiment>(
    `/stocks/threads-sentiment${refresh ? '?refresh=1' : ''}`,
    { timeout: 180000 }
  );
  return r.data;
}

// ─── PTT 股票板輿情 ───
export interface PttArticle {
  title: string;
  link: string;
  pushCount: number;
  date: string;
  author: string;
}
export interface PttSentiment {
  generatedAt: string;
  articleCount: number;
  hotTickers: { ticker: string; mentions: number; pushSum: number; titles: string[] }[];
  articles: PttArticle[];
}
export async function fetchPttSentiment(pages = 5, refresh = false): Promise<PttSentiment> {
  const r = await api.get<{ success: boolean } & PttSentiment>(
    `/stocks/ptt-sentiment?pages=${pages}${refresh ? '&refresh=1' : ''}`,
    { timeout: 60000 }
  );
  return r.data;
}

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  healthy: number;
  total: number;
  checks: { name: string; ok: boolean; ms: number; note?: string }[];
  generatedAt: string;
}
export async function fetchSystemHealth(): Promise<SystemHealth> {
  const r = await api.get<{ success: boolean } & SystemHealth>('/stocks/system-health', { timeout: 60000 });
  return r.data;
}

export async function fetchUniverseTickers(key: string): Promise<string[]> {
  const r = await api.get<{ success: boolean; tickers: string[] }>(
    `/stocks/universe-tickers?key=${encodeURIComponent(key)}`
  );
  return r.data.tickers;
}

// ─── 目標價缺口（Yahoo Finance 分析師共識）+ AI 新聞摘要 ───
export interface TargetGapRow {
  ticker: string;
  name: string | null;
  symbol: string | null;
  market: 'tw' | 'us';
  current_price: number | null;
  target_low: number | null;
  target_mean: number | null;
  target_high: number | null;
  target_median: number | null;
  analyst_count: number | null;
  gap_pct: number | null;
  has_data: boolean;
}

export async function fetchTargetGap(tickers: string[]): Promise<{
  count: number;
  with_data: number;
  rows: TargetGapRow[];
}> {
  const r = await api.post<{
    success: boolean;
    count: number;
    with_data: number;
    rows: TargetGapRow[];
  }>('/stocks/target-gap', { tickers }, { timeout: 60000 });
  return r.data;
}

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  published_at: string;
  snippet?: string;
}

export interface NewsSummary {
  one_liner: string;
  broker_targets: { broker: string; target: number | null; date: string; note?: string }[];
  consensus: { min: number | null; max: number | null; median: number | null; n: number } | null;
  catalysts: string[];
  risks: string[];
  disclaimer: string;
}

export async function fetchNewsSummary(ticker: string, limit = 12): Promise<{
  ticker: string;
  name: string | null;
  articles: NewsItem[];
  summary: NewsSummary | null;
  yahoo: TargetGapRow | null;
}> {
  const r = await api.get<{
    success: boolean;
    ticker: string;
    name: string | null;
    articles: NewsItem[];
    summary: NewsSummary | null;
    yahoo: TargetGapRow | null;
  }>(`/stocks/news-summary?ticker=${encodeURIComponent(ticker)}&limit=${limit}`, { timeout: 120000 });
  return r.data;
}

export async function fetchNews(ticker: string, limit = 15): Promise<{
  ticker: string;
  query: string;
  count: number;
  items: NewsItem[];
  sources: { name: string; ok: boolean; count: number }[];
}> {
  const r = await api.get<{
    success: boolean;
    ticker: string;
    query: string;
    count: number;
    items: NewsItem[];
    sources: { name: string; ok: boolean; count: number }[];
  }>(`/stocks/news?ticker=${encodeURIComponent(ticker)}&limit=${limit}`);
  return r.data;
}

export async function discoverPotentialStocks(params: DiscoverParams): Promise<{
  universe: string;
  mode: string;
  total: number;
  passing: number;
  rows: DiscoverRow[];
}> {
  const response = await api.post<{
    universe: string;
    mode: string;
    total: number;
    passing: number;
    rows: DiscoverRow[];
    success: boolean;
  }>('/stocks/discover', params, { timeout: 900000 }); // 全市場掃描可能需要 5+ 分鐘
  return response.data;
}

export async function fetchPrices(ticker: string, days = 365): Promise<{
  ticker: string;
  symbol: string;
  count: number;
  csv: string;
}> {
  const response = await api.get<{
    ticker: string;
    symbol: string;
    count: number;
    csv: string;
    success: boolean;
  }>('/stocks/fetch-prices', { params: { ticker, days } });
  return response.data;
}

export async function computeTechnicalIndicators(csv: string): Promise<{
  result: TechnicalIndicatorResult;
  disclaimer: string;
}> {
  const response = await api.post<{
    result: TechnicalIndicatorResult;
    disclaimer: string;
    success: boolean;
  }>('/stocks/indicators', { csv });
  return response.data;
}

export { api };
export default api;

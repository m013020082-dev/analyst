import {
  IndustryAnalysisResult,
  ScreenerResult,
  StockOpinionResult,
  BacktestPlanResult,
  TechnicalIndicatorResult,
} from '../../api/client';

const today = () => new Date().toISOString().slice(0, 10);

export function industryToMarkdown(r: IndustryAnalysisResult): string {
  const lines: string[] = [];
  lines.push(`# 產業趨勢分析：${r.industry}`);
  lines.push('');
  lines.push(`> ${r.region} · 未來 ${r.horizon_years} 年 · ${today()}`);
  lines.push('');
  lines.push('## 核心觀點');
  lines.push(r.thesis);
  lines.push('');
  lines.push('## 成長驅動因子');
  r.growth_drivers.forEach((d) => lines.push(`- ${d}`));
  lines.push('');
  lines.push('## 關鍵風險');
  r.key_risks.forEach((d) => lines.push(`- ${d}`));
  lines.push('');
  lines.push('## 產業價值鏈');
  r.value_chain.forEach((v) => lines.push(`- **${v.stage}**: ${v.description}`));
  lines.push('');
  lines.push('## 監控指標');
  r.monitoring_indicators.forEach((m) => lines.push(`- \`${m.indicator}\` — ${m.meaning}`));
  lines.push('');
  if (r.example_themes.length) {
    lines.push('## 可進一步研究的子題');
    r.example_themes.forEach((t) => lines.push(`- ${t}`));
    lines.push('');
  }
  lines.push('---');
  lines.push(`_${r.disclaimer}_`);
  return lines.join('\n');
}

export function screenerToMarkdown(r: ScreenerResult): string {
  const lines: string[] = [];
  const c = r.criteria;
  lines.push(`# 研究候選名單`);
  lines.push('');
  lines.push(`> ${c.industry || '廣泛市場'} · ${c.region} · 市值 ${c.market_cap} · 型態 ${c.growth_profile} · ${today()}`);
  if (c.notes) lines.push(`> 備註：${c.notes}`);
  lines.push('');
  lines.push('## 研究方向');
  lines.push(r.framework_summary);
  lines.push('');
  r.candidates.forEach((cand, i) => {
    lines.push(`## ${i + 1}. ${cand.category}`);
    lines.push(cand.rationale);
    lines.push('');
    if (cand.example_companies.length) {
      lines.push('**商業模式範例：** ' + cand.example_companies.join('、'));
      lines.push('');
    }
    if (cand.due_diligence_checklist.length) {
      lines.push('**盡職調查清單：**');
      cand.due_diligence_checklist.forEach((item) => lines.push(`- [ ] ${item}`));
      lines.push('');
    }
  });
  if (r.red_flags.length) {
    lines.push('## ⚠️ 常見警訊');
    r.red_flags.forEach((f) => lines.push(`- ${f}`));
    lines.push('');
  }
  lines.push('---');
  lines.push(`_${r.disclaimer}_`);
  return lines.join('\n');
}

export function opinionToMarkdown(r: StockOpinionResult): string {
  const lines: string[] = [];
  lines.push(`# 個股觀點：${r.company}${r.ticker ? ` (${r.ticker})` : ''}`);
  lines.push('');
  lines.push(`> ${r.region} · ${today()}`);
  lines.push('');
  lines.push('## 商業模式');
  lines.push(r.business_model);
  lines.push('');
  lines.push('## 護城河分析');
  r.moat.forEach((m) => {
    const tag = m.strength === 'strong' ? '強' : m.strength === 'weak' ? '弱' : '中';
    lines.push(`- **[${tag}] ${m.factor}** — ${m.note}`);
  });
  lines.push('');
  lines.push('## 看多論述（Bull Case）');
  lines.push(r.bull_case);
  lines.push('');
  lines.push('## 看空論述（Bear Case）');
  lines.push(r.bear_case);
  lines.push('');
  lines.push('## 估值方法論');
  lines.push(r.valuation_framework);
  lines.push('');
  lines.push('## 財報重點檢視');
  r.financial_focus.forEach((f) => lines.push(`- ${f}`));
  lines.push('');
  lines.push('## 追蹤指標');
  r.watch_indicators.forEach((w) => lines.push(`- ${w}`));
  lines.push('');
  lines.push('---');
  lines.push(`_${r.disclaimer}_`);
  return lines.join('\n');
}

export function backtestToMarkdown(r: BacktestPlanResult): string {
  const lines: string[] = [];
  lines.push(`# 回測計畫`);
  lines.push('');
  lines.push(`> ${r.market} · ${r.period} · ${today()}`);
  lines.push('');
  lines.push('## 策略描述');
  lines.push(r.strategy);
  lines.push('');
  lines.push('## 訊號定義');
  lines.push(r.signal_definition);
  lines.push('');
  lines.push('## 進場規則');
  r.entry_rules.forEach((e, i) => lines.push(`${i + 1}. ${e}`));
  lines.push('');
  lines.push('## 出場規則');
  r.exit_rules.forEach((e, i) => lines.push(`${i + 1}. ${e}`));
  lines.push('');
  lines.push('## 部位規模');
  lines.push(r.position_sizing);
  lines.push('');
  lines.push('## 評估指標');
  r.metrics_to_track.forEach((m) => lines.push(`- **${m.metric}** — ${m.meaning}`));
  lines.push('');
  lines.push('## 常見偏誤與避免方式');
  r.common_biases.forEach((b) => lines.push(`- **${b.bias}**：${b.mitigation}`));
  lines.push('');
  lines.push('## 資料需求');
  r.data_requirements.forEach((d) => lines.push(`- ${d}`));
  lines.push('');
  lines.push('---');
  lines.push(`_${r.disclaimer}_`);
  return lines.join('\n');
}

export function indicatorsToMarkdown(r: TechnicalIndicatorResult): string {
  const lines: string[] = [];
  lines.push(`# 技術指標計算結果`);
  lines.push('');
  lines.push(`> 共 ${r.count} 筆 · ${r.date_range.start} ~ ${r.date_range.end} · ${today()}`);
  lines.push('');
  lines.push('## 觀察結論');
  r.observations.forEach((o) => lines.push(`- ${o}`));
  lines.push('');
  lines.push('## 最近 20 筆指標數值');
  lines.push('');
  lines.push('| 日期 | 收盤 | MA5 | MA20 | MA60 | RSI14 | MACD | Signal | Hist |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  const fmt = (n: number | null, d = 2) => (n === null ? '—' : n.toFixed(d));
  const start = Math.max(0, r.count - 20);
  for (let i = start; i < r.count; i++) {
    lines.push(
      `| ${r.dates[i]} | ${fmt(r.closes[i])} | ${fmt(r.ma.ma5[i])} | ${fmt(r.ma.ma20[i])} | ` +
        `${fmt(r.ma.ma60[i])} | ${fmt(r.rsi14[i], 1)} | ${fmt(r.macd.macd_line[i], 3)} | ` +
        `${fmt(r.macd.signal_line[i], 3)} | ${fmt(r.macd.histogram[i], 3)} |`
    );
  }
  return lines.join('\n');
}

function escapeTripleQuote(s: string): string {
  return s.replace(/"""/g, '\\"\\"\\"');
}

export function backtestToPython(r: BacktestPlanResult): string {
  const today = new Date().toISOString().slice(0, 10);
  const entryRules = r.entry_rules.map((e, i) => `      ${i + 1}. ${e}`).join('\n');
  const exitRules = r.exit_rules.map((e, i) => `      ${i + 1}. ${e}`).join('\n');
  const dataReqs = r.data_requirements.map((d) => `# - ${d}`).join('\n');
  const biases = r.common_biases
    .map((b) => `# - ${b.bias}: ${b.mitigation}`)
    .join('\n');
  const metricNames = r.metrics_to_track.map((m) => m.metric).join(', ');

  return `"""
Backtest skeleton — generated ${today}
Strategy : ${escapeTripleQuote(r.strategy)}
Market   : ${r.market}
Period   : ${r.period}

Signal definition:
  ${escapeTripleQuote(r.signal_definition)}

DISCLAIMER: This is an auto-generated skeleton. It does NOT execute a real
backtest. You must (1) supply your own historical data, (2) implement the
entry/exit logic, and (3) validate results carefully before any real use.
"""

import numpy as np
import pandas as pd

# ─── Required data ───
${dataReqs || '# - daily OHLCV'}


def load_data() -> pd.DataFrame:
    """TODO: load OHLCV / fundamental data here.

    Expected columns at minimum: date (index), open, high, low, close, volume.
    """
    raise NotImplementedError("Implement data loading from your data source")


def compute_signals(df: pd.DataFrame) -> pd.DataFrame:
    """Encode strategy signals as boolean columns 'entry' and 'exit'.

    Entry rules:
${entryRules || '      (none specified)'}

    Exit rules:
${exitRules || '      (none specified)'}
    """
    df = df.copy()
    df["entry"] = False  # TODO: encode entry rules
    df["exit"] = False   # TODO: encode exit rules
    return df


def size_position(df: pd.DataFrame) -> pd.Series:
    """Position sizing rule: ${escapeTripleQuote(r.position_sizing)}"""
    # TODO: implement (e.g. fixed fraction, volatility-target, Kelly, etc.)
    return pd.Series(1.0, index=df.index)


def run_backtest(df: pd.DataFrame) -> pd.DataFrame:
    """Simple long-only event-driven loop.

    Replace with vectorbt / backtrader / your engine of choice for production.
    """
    df = compute_signals(df)
    df["size"] = size_position(df)
    df["returns"] = df["close"].pct_change().fillna(0.0)

    in_pos = False
    positions = []
    for i in range(len(df)):
        if not in_pos and bool(df["entry"].iloc[i]):
            in_pos = True
        elif in_pos and bool(df["exit"].iloc[i]):
            in_pos = False
        positions.append(1 if in_pos else 0)
    df["position"] = positions
    df["strategy_returns"] = df["position"].shift(1).fillna(0) * df["returns"] * df["size"]
    df["equity"] = (1 + df["strategy_returns"]).cumprod()
    return df


def compute_metrics(df: pd.DataFrame) -> dict:
    """Metrics suggested by the plan: ${metricNames}"""
    r = df["strategy_returns"]
    eq = df["equity"]
    out: dict = {}

    if r.std() > 0:
        out["sharpe_annualized"] = float(r.mean() / r.std() * np.sqrt(252))
    else:
        out["sharpe_annualized"] = float("nan")

    rolling_max = eq.cummax()
    drawdown = eq / rolling_max - 1.0
    out["max_drawdown"] = float(drawdown.min())

    entries = (df["position"].diff() == 1).sum()
    out["trade_count"] = int(entries)

    wins = ((df["position"].shift(1) == 1) & (r > 0)).sum()
    losses = ((df["position"].shift(1) == 1) & (r < 0)).sum()
    out["win_rate"] = float(wins / (wins + losses)) if (wins + losses) > 0 else float("nan")

    gross_profit = r[r > 0].sum()
    gross_loss = -r[r < 0].sum()
    out["profit_factor"] = float(gross_profit / gross_loss) if gross_loss > 0 else float("nan")

    return out


# ─── Common biases to guard against ───
${biases || '# (none specified)'}


if __name__ == "__main__":
    df = load_data()
    df = run_backtest(df)
    metrics = compute_metrics(df)
    print(f"Final equity: {df['equity'].iloc[-1]:.4f}")
    for k, v in metrics.items():
        print(f"{k:>20s}: {v}")
`;
}

export function downloadPython(text: string, filename: string): void {
  const blob = new Blob([text], { type: 'text/x-python;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.py') ? filename : `${filename}.py`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadMarkdown(text: string, filename: string): void {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.md') ? filename : `${filename}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

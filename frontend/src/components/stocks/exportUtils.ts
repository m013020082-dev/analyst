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
Backtest — generated ${today}
Strategy : ${escapeTripleQuote(r.strategy)}
Market   : ${r.market}
Period   : ${r.period}

Signal definition:
  ${escapeTripleQuote(r.signal_definition)}

This script is RUNNABLE out of the box: it fetches daily prices from stooq.com
(no API key) and runs a placeholder SMA(20)/SMA(60) golden-cross strategy so
you can see end-to-end mechanics. Replace compute_signals() with the rules
listed below to backtest the real strategy.

DISCLAIMER: This is a research/teaching template, NOT investment advice.
Returns from any backtest are no guarantee of future performance. Validate
data quality, beware of survivorship/lookahead bias, and use at your own risk.

Requirements: python>=3.9, pandas, numpy, matplotlib
  pip install pandas numpy matplotlib
"""
from __future__ import annotations

import io
import urllib.request
from datetime import datetime, timedelta

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

# ═══════════════════════════════════════════
# Configuration — edit these
# ═══════════════════════════════════════════
TICKER = "aapl.us"   # stooq symbol (US: aapl.us / TW: 2330.tw / HK: 0700.hk ...)
DAYS = 365 * 3       # how far back to fetch
OUTPUT_PNG = "equity_curve.png"

# ─── Required data per the plan ───
${dataReqs || '# - daily OHLCV'}


def load_data(ticker: str = TICKER, days: int = DAYS) -> pd.DataFrame:
    """Fetch daily OHLCV from stooq.com (free, no API key).

    Returns DataFrame indexed by date with columns: open, high, low, close, volume.
    """
    end = datetime.utcnow()
    start = end - timedelta(days=days)
    fmt = "%Y%m%d"
    url = (
        f"https://stooq.com/q/d/l/?s={ticker}"
        f"&i=d&d1={start.strftime(fmt)}&d2={end.strftime(fmt)}"
    )
    with urllib.request.urlopen(url, timeout=15) as resp:
        text = resp.read().decode("utf-8", errors="replace")
    if not text or text.lower().startswith("no data") or "<html" in text.lower():
        raise RuntimeError(f"Stooq returned no data for {ticker}. Check the symbol format.")
    df = pd.read_csv(io.StringIO(text))
    df.columns = [c.strip().lower() for c in df.columns]
    if "date" not in df.columns or "close" not in df.columns:
        raise RuntimeError(f"Unexpected stooq response: {df.columns.tolist()}")
    df["date"] = pd.to_datetime(df["date"])
    df = df.set_index("date").sort_index()
    df = df[~df["close"].isin(["N/D"])].copy()
    for col in ("open", "high", "low", "close", "volume"):
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    df = df.dropna(subset=["close"])
    print(f"Loaded {len(df)} rows for {ticker} ({df.index.min().date()} to {df.index.max().date()})")
    return df


def compute_signals(df: pd.DataFrame) -> pd.DataFrame:
    """Encode strategy signals as boolean columns 'entry' and 'exit'.

    Entry rules from plan:
${entryRules || '      (none specified)'}

    Exit rules from plan:
${exitRules || '      (none specified)'}

    PLACEHOLDER below: SMA(20) crossing above SMA(60) → entry,
    SMA(20) crossing below SMA(60) → exit. Replace with the real rules.
    """
    df = df.copy()
    df["sma20"] = df["close"].rolling(20).mean()
    df["sma60"] = df["close"].rolling(60).mean()
    cross_up = (df["sma20"] > df["sma60"]) & (df["sma20"].shift(1) <= df["sma60"].shift(1))
    cross_dn = (df["sma20"] < df["sma60"]) & (df["sma20"].shift(1) >= df["sma60"].shift(1))
    df["entry"] = cross_up.fillna(False)
    df["exit"] = cross_dn.fillna(False)
    return df


def size_position(df: pd.DataFrame) -> pd.Series:
    """Position sizing rule from plan: ${escapeTripleQuote(r.position_sizing)}

    Default: full allocation when in position.
    """
    return pd.Series(1.0, index=df.index)


def run_backtest(df: pd.DataFrame) -> pd.DataFrame:
    """Long-only event-driven loop. Buy at next-bar open is approximated
    by shifting the position by 1 bar (avoids lookahead).
    """
    df = compute_signals(df)
    df["size"] = size_position(df)
    df["returns"] = df["close"].pct_change().fillna(0.0)

    in_pos = False
    positions: list[int] = []
    for i in range(len(df)):
        if not in_pos and bool(df["entry"].iloc[i]):
            in_pos = True
        elif in_pos and bool(df["exit"].iloc[i]):
            in_pos = False
        positions.append(1 if in_pos else 0)
    df["position"] = positions
    df["strategy_returns"] = df["position"].shift(1).fillna(0) * df["returns"] * df["size"]
    df["equity"] = (1 + df["strategy_returns"]).cumprod()
    df["buy_hold"] = (1 + df["returns"]).cumprod()
    return df


def compute_metrics(df: pd.DataFrame) -> dict:
    """Plan suggests tracking: ${metricNames}"""
    r = df["strategy_returns"]
    eq = df["equity"]
    out: dict = {}

    out["sharpe_annualized"] = float(r.mean() / r.std() * np.sqrt(252)) if r.std() > 0 else float("nan")

    rolling_max = eq.cummax()
    drawdown = eq / rolling_max - 1.0
    out["max_drawdown"] = float(drawdown.min())

    entries = int((df["position"].diff() == 1).sum())
    out["trade_count"] = entries

    wins = int(((df["position"].shift(1) == 1) & (r > 0)).sum())
    losses = int(((df["position"].shift(1) == 1) & (r < 0)).sum())
    out["win_rate"] = float(wins / (wins + losses)) if (wins + losses) > 0 else float("nan")

    gross_profit = float(r[r > 0].sum())
    gross_loss = float(-r[r < 0].sum())
    out["profit_factor"] = (gross_profit / gross_loss) if gross_loss > 0 else float("nan")

    out["final_equity"] = float(eq.iloc[-1]) if len(eq) else float("nan")
    out["buy_hold_equity"] = float(df["buy_hold"].iloc[-1]) if "buy_hold" in df else float("nan")
    return out


def plot_equity(df: pd.DataFrame, metrics: dict, ticker: str = TICKER, output: str = OUTPUT_PNG) -> None:
    """Plot equity curve + drawdown + price/SMAs to a single PNG."""
    fig, axes = plt.subplots(3, 1, figsize=(11, 9), sharex=True, gridspec_kw={"height_ratios": [3, 1.5, 2]})

    axes[0].plot(df.index, df["equity"], label="Strategy", linewidth=1.5)
    if "buy_hold" in df:
        axes[0].plot(df.index, df["buy_hold"], label="Buy & Hold", linewidth=1, alpha=0.6)
    axes[0].set_ylabel("Equity (×)")
    axes[0].set_title(
        f"{ticker} — Sharpe={metrics.get('sharpe_annualized', float('nan')):.2f}  "
        f"MaxDD={metrics.get('max_drawdown', 0)*100:.1f}%  "
        f"Trades={metrics.get('trade_count', 0)}  "
        f"WinRate={metrics.get('win_rate', float('nan'))*100:.1f}%"
    )
    axes[0].legend(loc="upper left")
    axes[0].grid(alpha=0.3)

    rolling_max = df["equity"].cummax()
    dd = df["equity"] / rolling_max - 1.0
    axes[1].fill_between(df.index, dd * 100, 0, color="#dc2626", alpha=0.3)
    axes[1].set_ylabel("Drawdown (%)")
    axes[1].grid(alpha=0.3)

    axes[2].plot(df.index, df["close"], label="Close", linewidth=0.8, color="#374151")
    if "sma20" in df:
        axes[2].plot(df.index, df["sma20"], label="SMA(20)", linewidth=1, color="#fb923c")
    if "sma60" in df:
        axes[2].plot(df.index, df["sma60"], label="SMA(60)", linewidth=1, color="#a855f7")
    entries_idx = df.index[df["entry"].fillna(False)]
    exits_idx = df.index[df["exit"].fillna(False)]
    if len(entries_idx) > 0:
        axes[2].scatter(entries_idx, df.loc[entries_idx, "close"], marker="^", color="#10b981", s=40, zorder=5, label="Entry")
    if len(exits_idx) > 0:
        axes[2].scatter(exits_idx, df.loc[exits_idx, "close"], marker="v", color="#dc2626", s=40, zorder=5, label="Exit")
    axes[2].set_ylabel("Price")
    axes[2].legend(loc="upper left")
    axes[2].grid(alpha=0.3)

    fig.tight_layout()
    fig.savefig(output, dpi=120)
    print(f"Saved chart to {output}")


# ─── Common biases to guard against ───
${biases || '# (none specified)'}


if __name__ == "__main__":
    df = load_data()
    df = run_backtest(df)
    metrics = compute_metrics(df)
    print()
    for k, v in metrics.items():
        if isinstance(v, float):
            print(f"  {k:>20s}: {v:.4f}")
        else:
            print(f"  {k:>20s}: {v}")
    plot_equity(df, metrics)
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

// Solana Long-Tail Token Risk Radar — scoring engine
// Pure functions, no I/O. Risk scores are 0 (safest) .. 100 (riskiest).
// All formulas are documented in README.md and mirrored here.

export const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

// Piecewise-linear interpolation over sorted [x, y] anchor points.
export function piecewise(x, anchors) {
  if (x == null || Number.isNaN(x)) return null;
  if (x <= anchors[0][0]) return anchors[0][1];
  for (let i = 1; i < anchors.length; i++) {
    if (x <= anchors[i][0]) {
      const [x0, y0] = anchors[i - 1];
      const [x1, y1] = anchors[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return anchors[anchors.length - 1][1];
}

const log10 = (v) => (v > 0 ? Math.log10(v) : null);

// --- Dimension 1: Liquidity risk -------------------------------------------
// Inputs: totalReserveUsd, topPoolShare (0..1), liquidityToMcap (reserve/mcap)
export function liquidityRisk({ totalReserveUsd, topPoolShare, liquidityToMcap }) {
  const parts = [];
  const depth = piecewise(log10(totalReserveUsd), [
    [2, 98], [3, 88], [4, 68], [5, 42], [6, 18], [7, 6], [8, 2],
  ]);
  if (depth != null) parts.push([depth, 0.55]);
  const concentration = piecewise(topPoolShare, [
    [0.3, 8], [0.5, 22], [0.7, 42], [0.85, 62], [0.95, 80], [1, 88],
  ]);
  if (concentration != null) parts.push([concentration, 0.2]);
  const ratio = piecewise(liquidityToMcap, [
    [0.005, 78], [0.02, 60], [0.05, 44], [0.1, 30], [0.2, 16], [0.4, 8], [1, 4],
  ]);
  if (ratio != null) parts.push([ratio, 0.25]);
  return weighted(parts);
}

// --- Dimension 2: Holder concentration risk --------------------------------
// Inputs: top10Pct (0..100), top1Pct (0..100, optional), holderCount
export function holderRisk({ top10Pct, top1Pct, holderCount }) {
  const parts = [];
  const top10 = piecewise(top10Pct, [
    [5, 4], [15, 14], [25, 28], [40, 48], [55, 64], [70, 80], [85, 92], [100, 99],
  ]);
  if (top10 != null) parts.push([top10, 0.55]);
  const top1 = piecewise(top1Pct, [
    [1, 4], [3, 14], [5, 26], [10, 44], [20, 66], [35, 84], [50, 95],
  ]);
  if (top1 != null) parts.push([top1, 0.25]);
  const breadth = piecewise(log10(holderCount), [
    [1, 95], [2, 80], [3, 58], [4, 34], [5, 16], [6, 6],
  ]);
  if (breadth != null) parts.push([breadth, 0.2]);
  return weighted(parts);
}

// --- Dimension 3: Activity risk ---------------------------------------------
// Inputs: uniqueTraders24h, txCount24h, sellShare (sells/(buys+sells), 0..1)
export function activityRisk({ uniqueTraders24h, txCount24h, sellShare }) {
  const parts = [];
  const traders = piecewise(log10(uniqueTraders24h), [
    [0, 96], [1, 82], [2, 58], [3, 32], [3.5, 18], [4, 8],
  ]);
  if (traders != null) parts.push([traders, 0.5]);
  const txs = piecewise(log10(txCount24h), [
    [0, 94], [1, 78], [2, 52], [3, 26], [4, 10], [5, 4],
  ]);
  if (txs != null) parts.push([txs, 0.3]);
  const pressure = piecewise(sellShare, [
    [0.3, 12], [0.45, 22], [0.55, 34], [0.65, 52], [0.75, 70], [0.85, 86], [1, 96],
  ]);
  if (pressure != null) parts.push([pressure, 0.2]);
  return weighted(parts);
}

// --- Dimension 4: Anomaly risk ----------------------------------------------
// Inputs: absChange1hPct, absChange24hPct, volumeToLiquidity (24h vol / reserve),
//         poolAgeDays (age of oldest/top pool)
export function anomalyRisk({ absChange1hPct, absChange24hPct, volumeToLiquidity, poolAgeDays }) {
  const parts = [];
  const c1 = piecewise(absChange1hPct, [
    [1, 4], [3, 12], [5, 24], [10, 42], [20, 62], [40, 80], [80, 94],
  ]);
  if (c1 != null) parts.push([c1, 0.3]);
  const c24 = piecewise(absChange24hPct, [
    [3, 4], [8, 12], [15, 24], [30, 42], [60, 62], [120, 80], [300, 94],
  ]);
  if (c24 != null) parts.push([c24, 0.3]);
  const churn = piecewise(volumeToLiquidity, [
    [0.05, 30], [0.2, 14], [0.5, 10], [1, 16], [2, 30], [4, 50], [8, 72], [15, 88],
  ]);
  if (churn != null) parts.push([churn, 0.2]);
  const age = piecewise(poolAgeDays, [
    [0.25, 96], [1, 86], [3, 70], [7, 52], [14, 36], [30, 20], [90, 8], [365, 3],
  ]);
  if (age != null) parts.push([age, 0.2]);
  return weighted(parts);
}

function weighted(parts) {
  if (!parts.length) return null;
  const wSum = parts.reduce((s, [, w]) => s + w, 0);
  return clamp(parts.reduce((s, [v, w]) => s + v * w, 0) / wSum);
}

// --- Composite ---------------------------------------------------------------
export const WEIGHTS = { liquidity: 0.3, holders: 0.3, activity: 0.2, anomaly: 0.2 };

export function compositeRisk(dims) {
  const parts = [];
  for (const [k, w] of Object.entries(WEIGHTS)) {
    if (dims[k] != null) parts.push([dims[k], w]);
  }
  if (!parts.length) return null;
  const wSum = parts.reduce((s, [, w]) => s + w, 0);
  let score = clamp(parts.reduce((s, [v, w]) => s + v * w, 0) / wSum);
  // Weakest-link floor: a token that is extreme on several independent
  // dimensions is extreme overall — one healthy-looking dimension (e.g.
  // frenetic trading in a brand-new pool) must not average that away.
  const extreme = parts.filter(([v]) => v >= 70).length;
  if (extreme >= 3) score = Math.max(score, 82);
  else if (extreme === 2) score = Math.max(score, 70);
  return score;
}

export function grade(score) {
  if (score == null) return { letter: "?", label: "Insufficient data" };
  if (score < 25) return { letter: "A", label: "Low risk" };
  if (score < 45) return { letter: "B", label: "Moderate risk" };
  if (score < 65) return { letter: "C", label: "Elevated risk" };
  if (score < 82) return { letter: "D", label: "High risk" };
  return { letter: "F", label: "Extreme risk" };
}

// Build the four dimension inputs from a normalized token snapshot
// (produced by src/data.js). Returns {dims, composite, grade, flags}.
export function scoreToken(s) {
  const topPoolShare =
    s.totalReserveUsd > 0 && s.topPoolReserveUsd != null
      ? Math.min(1, s.topPoolReserveUsd / s.totalReserveUsd)
      : null;
  const mcap = s.marketCapUsd ?? s.fdvUsd;
  const liquidityToMcap =
    mcap > 0 && s.totalReserveUsd != null ? s.totalReserveUsd / mcap : null;
  const tx = s.tx24h || {};
  const txCount = (tx.buys || 0) + (tx.sells || 0);
  const sellShare = txCount > 0 ? (tx.sells || 0) / txCount : null;
  const volumeToLiquidity =
    s.totalReserveUsd > 0 && s.volume24hUsd != null
      ? s.volume24hUsd / s.totalReserveUsd
      : null;

  const dims = {
    liquidity: liquidityRisk({
      totalReserveUsd: s.totalReserveUsd,
      topPoolShare,
      liquidityToMcap,
    }),
    holders: holderRisk({
      top10Pct: s.holders?.top10Pct,
      top1Pct: s.holders?.top1Pct,
      holderCount: s.holders?.count,
    }),
    activity: activityRisk({
      uniqueTraders24h: tx.uniqueTraders,
      txCount24h: txCount || null,
      sellShare,
    }),
    anomaly: anomalyRisk({
      absChange1hPct: s.priceChange1hPct != null ? Math.abs(s.priceChange1hPct) : null,
      absChange24hPct: s.priceChange24hPct != null ? Math.abs(s.priceChange24hPct) : null,
      volumeToLiquidity,
      poolAgeDays: s.topPoolAgeDays,
    }),
  };
  const composite = compositeRisk(dims);
  const flags = [];
  if (dims.holders == null) flags.push("Holder data unavailable — score excludes holder dimension");
  if (s.totalReserveUsd != null && s.totalReserveUsd < 10000) flags.push("Liquidity under $10k — exit may be impossible at size");
  if (s.holders?.top10Pct != null && s.holders.top10Pct > 60) flags.push("Top 10 holders control over 60% of supply");
  if (s.topPoolAgeDays != null && s.topPoolAgeDays < 1) flags.push("Top pool is less than 24h old");
  if (sellShare != null && sellShare > 0.7) flags.push("Sell pressure above 70% of 24h transactions");
  return { dims, composite, grade: grade(composite), flags, derived: { topPoolShare, liquidityToMcap, sellShare, volumeToLiquidity } };
}

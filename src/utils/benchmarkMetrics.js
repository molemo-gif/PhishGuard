/**
 * Metrics for PhishGuard benchmark runs (binary labels: scam = positive class).
 * Computed client-side from /api/benchmark/run row results.
 */

function evaluatedRows(results) {
  return results.filter((r) => !r.skipped && r.predicted != null && r.correct !== null);
}

export function computeMetrics(results) {
  const ev = evaluatedRows(results);
  const correct = ev.filter((r) => r.correct).length;
  const wrong = ev.length - correct;
  const accuracyPct = ev.length ? (correct / ev.length) * 100 : 0;

  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;

  for (const r of ev) {
    const exp = r.expectedNormalized;
    const pred = r.predicted;
    if (exp === "scam" && pred === "scam") tp += 1;
    else if (exp === "safe" && pred === "safe") tn += 1;
    else if (exp === "safe" && pred === "scam") fp += 1;
    else if (exp === "scam" && pred === "safe") fn += 1;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;

  const predictedScam = ev.filter((r) => r.predicted === "scam").length;
  const predictedSafe = ev.length - predictedScam;

  return {
    totalRows: results.length,
    evaluatedCount: ev.length,
    skippedCount: results.length - ev.length,
    correct,
    wrong,
    accuracyPct,
    precision,
    recall,
    falsePositives: fp,
    falseNegatives: fn,
    truePositives: tp,
    trueNegatives: tn,
    predictedScam,
    predictedSafe,
  };
}

export function computeCategoryBreakdown(results) {
  const types = ["email", "sms", "url"];
  const out = {};
  for (const t of types) {
    const subset = results.filter((r) => r.type === t && !r.skipped && r.predicted != null);
    const m = computeMetrics(subset);
    out[t] = {
      ...m,
      label: t === "email" ? "Email" : t === "sms" ? "SMS" : "URL",
    };
  }
  return out;
}

export function formatPct(value, digits = 2) {
  if (value == null || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatAccuracy(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toFixed(2)}%`;
}

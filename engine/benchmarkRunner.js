/**
 * Benchmark batch runner — uses runAnalyze for each row (same engine as live scans).
 */

import { runAnalyze } from "./analyzer.js";

/** Binary label: anything not Safe is treated as scam for accuracy metrics. */
export function riskLevelToLabel(riskLevel) {
  return String(riskLevel).toUpperCase() === "SAFE" ? "safe" : "scam";
}

export function normalizeExpected(raw) {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (["scam", "phishing", "malicious", "1", "true", "yes"].includes(s)) return "scam";
  if (["safe", "legitimate", "benign", "0", "false", "no"].includes(s)) return "safe";
  return null;
}

/**
 * @param {'email'|'sms'|'url'} type
 * @param {string} content
 */
export function normalizeBenchmarkInput(type, content) {
  const t = String(type || "")
    .trim()
    .toLowerCase();
  let raw = String(content ?? "").trim();

  if (t === "url" && raw && !/^https?:\/\//i.test(raw)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(raw)) {
      raw = raw.startsWith("http") ? raw : `https://${raw}`;
    }
  }

  return raw;
}

/**
 * @param {Array<{ type: string, content: string, expected: string }>} rows
 */
export function runBenchmark(rows) {
  const startedAt = new Date().toISOString();
  const results = [];
  const issues = [];

  rows.forEach((row, rowIndex) => {
    const type = String(row?.type ?? "")
      .trim()
      .toLowerCase();
    const content = normalizeBenchmarkInput(type, row?.content);
    const expectedNorm = normalizeExpected(row?.expected);

    if (!["email", "sms", "url"].includes(type)) {
      issues.push({ rowIndex, message: `Invalid type "${row.type}". Use email, sms, or url.` });
      results.push({
        rowIndex,
        type,
        content,
        expected: row?.expected ?? "",
        expectedNormalized: expectedNorm,
        predicted: null,
        riskLevel: null,
        score: null,
        correct: null,
        skipped: true,
        error: "Invalid row type.",
      });
      return;
    }

    if (!content) {
      issues.push({ rowIndex, message: "Empty content." });
      results.push({
        rowIndex,
        type,
        content: "",
        expected: row?.expected ?? "",
        expectedNormalized: expectedNorm,
        predicted: null,
        riskLevel: null,
        score: null,
        correct: null,
        skipped: true,
        error: "Empty content.",
      });
      return;
    }

    if (expectedNorm === null) {
      issues.push({ rowIndex, message: `Invalid expected label "${row?.expected}". Use scam or safe.` });
      results.push({
        rowIndex,
        type,
        content,
        expected: row?.expected ?? "",
        expectedNormalized: null,
        predicted: null,
        riskLevel: null,
        score: null,
        correct: null,
        skipped: true,
        error: "Invalid expected label.",
      });
      return;
    }

    try {
      const analyzed = runAnalyze(content, type);
      if (!analyzed.ok) {
        const msg = analyzed.error || "Analyze failed.";
        console.warn(`[benchmark] row ${rowIndex} skipped:`, msg);
        issues.push({ rowIndex, message: msg });
        results.push({
          rowIndex,
          type,
          content,
          expected: row?.expected ?? "",
          expectedNormalized: expectedNorm,
          predicted: null,
          riskLevel: null,
          score: null,
          correct: null,
          skipped: true,
          error: msg,
        });
        return;
      }

      const predicted = riskLevelToLabel(analyzed.riskLevel);
      const correct = predicted === expectedNorm;

      results.push({
        rowIndex,
        type,
        content,
        expected: row?.expected ?? "",
        expectedNormalized: expectedNorm,
        predicted,
        riskLevel: analyzed.riskLevel,
        score: analyzed.score,
        correct,
        skipped: false,
        error: null,
      });
    } catch (err) {
      const msg = err?.message || String(err);
      console.warn(`[benchmark] row ${rowIndex} error:`, msg);
      issues.push({ rowIndex, message: msg });
      results.push({
        rowIndex,
        type,
        content,
        expected: row?.expected ?? "",
        expectedNormalized: expectedNorm,
        predicted: null,
        riskLevel: null,
        score: null,
        correct: null,
        skipped: true,
        error: msg,
      });
    }
  });

  const finishedAt = new Date().toISOString();

  return {
    startedAt,
    finishedAt,
    results,
    issues,
  };
}

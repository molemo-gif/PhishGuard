import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatAccuracy, formatPct } from "./benchmarkMetrics";

/**
 * @param {object} opts
 * @param {object} opts.metrics
 * @param {object} opts.categoryBreakdown
 * @param {Array} opts.results
 * @param {object} opts.timestamps - { startedAt, finishedAt }
 */
export function downloadBenchmarkPdf({ metrics, categoryBreakdown, results, timestamps, fileStem = "phishguard-benchmark" }) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 48;
  let y = margin;

  doc.setFillColor(16, 185, 129);
  doc.rect(0, 0, 595, 72, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text("PhishGuard AI Benchmark Suite", margin, 42);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  y = 92;
  doc.text("Measure and improve scam detection accuracy with real-world datasets.", margin, y);
  y += 18;
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Started: ${timestamps?.startedAt || "—"}`, margin, y);
  y += 14;
  doc.text(`Finished: ${timestamps?.finishedAt || "—"}`, margin, y);
  y += 26;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.text("Summary metrics", margin, y);
  y += 8;

  const summaryBody = [
    ["Total rows", String(metrics?.totalRows ?? "—")],
    ["Evaluated", String(metrics?.evaluatedCount ?? "—")],
    ["Skipped", String(metrics?.skippedCount ?? "—")],
    ["Correct", String(metrics?.correct ?? "—")],
    ["Wrong", String(metrics?.wrong ?? "—")],
    ["Accuracy", formatAccuracy(metrics?.accuracyPct)],
    ["Precision", formatPct(metrics?.precision)],
    ["Recall", formatPct(metrics?.recall)],
    ["False positives", String(metrics?.falsePositives ?? "—")],
    ["False negatives", String(metrics?.falseNegatives ?? "—")],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Metric", "Value"]],
    body: summaryBody,
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [16, 185, 129] },
  });

  y = doc.lastAutoTable.finalY + 24;

  doc.setFontSize(12);
  doc.text("Per-category accuracy", margin, y);
  y += 8;

  const catRows = ["email", "sms", "url"].map((k) => {
    const c = categoryBreakdown?.[k];
    if (!c) return [k, "—", "—"];
    return [c.label, formatAccuracy(c.accuracyPct), `${c.correct}/${c.evaluatedCount}`];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Category", "Accuracy", "Correct / evaluated"]],
    body: catRows,
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [59, 130, 246] },
  });

  y = doc.lastAutoTable.finalY + 24;

  doc.setFontSize(12);
  doc.text("Row-level results (truncated)", margin, y);
  y += 8;

  const tableRows = (results || []).slice(0, 80).map((r) => [
    String(r.type),
    String(r.content).slice(0, 70),
    String(r.expectedNormalized ?? r.expected ?? ""),
    String(r.predicted ?? ""),
    r.correct === true ? "yes" : r.correct === false ? "no" : "skip",
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [["Type", "Content", "Expected", "Predicted", "Correct"]],
    body: tableRows,
    styles: { fontSize: 7, cellPadding: 4 },
    headStyles: { fillColor: [24, 24, 27] },
  });

  if ((results || []).length > 80) {
    const footY = doc.lastAutoTable.finalY + 16;
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Showing first 80 of ${results.length} rows. Export CSV for the full dataset.`, margin, footY);
  }

  doc.save(`${fileStem}.pdf`);
}

import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";

import CsvUploadZone from "../components/admin/CsvUploadZone.jsx";
import MetricCards from "../components/admin/MetricCards.jsx";
import BenchmarkCharts from "../components/admin/BenchmarkCharts.jsx";
import CategoryBreakdown from "../components/admin/CategoryBreakdown.jsx";
import ResultsTable from "../components/admin/ResultsTable.jsx";
import BenchmarkHistoryPanel from "../components/admin/BenchmarkHistoryPanel.jsx";

import { parseBenchmarkCsv, exportResultsCsv } from "../utils/csvBenchmark.js";
import { computeMetrics, computeCategoryBreakdown } from "../utils/benchmarkMetrics.js";
import { downloadBenchmarkPdf } from "../utils/pdfReport.js";
import { runBenchmarkApi } from "../services/benchmarkApi.js";

const HISTORY_KEY = "phishguard:benchmarkHistory";
const MAX_HISTORY = 15;

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(entries) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY)));
  } catch {
    /* quota / private mode */
  }
}

function deltaAccuracyPts(prev, next) {
  if (prev == null || next == null) return null;
  const d = next - prev;
  if (Number.isNaN(d)) return null;
  const sign = d > 0 ? "+" : "";
  return `${sign}${d.toFixed(2)} pts`;
}

function deltaRatePts(prev, next) {
  if (prev == null || next == null) return null;
  const d = (next - prev) * 100;
  if (Number.isNaN(d)) return null;
  const sign = d > 0 ? "+" : "";
  return `${sign}${d.toFixed(2)} pp`;
}

export default function AdminTestingPage() {
  const [csvRows, setCsvRows] = useState(null);
  const [csvFileName, setCsvFileName] = useState("");
  const [parseError, setParseError] = useState(null);

  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState(null);

  const [timestamps, setTimestamps] = useState({ startedAt: null, finishedAt: null });
  const [results, setResults] = useState(null);
  const [issues, setIssues] = useState([]);

  const [history, setHistory] = useState(() => loadHistory());
  const [previousSnapshot, setPreviousSnapshot] = useState(null);

  const metrics = useMemo(() => (results ? computeMetrics(results) : null), [results]);
  const categoryBreakdown = useMemo(
    () => (results ? computeCategoryBreakdown(results) : null),
    [results],
  );

  const comparison = useMemo(() => {
    if (!previousSnapshot || !metrics) return null;
    const p = previousSnapshot.metrics;
    if (!p) return null;
    return {
      accuracyDelta: deltaAccuracyPts(p.accuracyPct, metrics.accuracyPct),
      precisionDelta: deltaRatePts(p.precision, metrics.precision),
      recallDelta: deltaRatePts(p.recall, metrics.recall),
    };
  }, [metrics, previousSnapshot]);

  const handleFile = async (file) => {
    setParseError(null);
    setCsvFileName(file.name);
    try {
      const { rows } = await parseBenchmarkCsv(file);
      setCsvRows(rows);
    } catch (e) {
      setCsvRows(null);
      setParseError(e.message || "Invalid CSV.");
    }
  };

  const handleRun = async () => {
    if (!csvRows?.length) {
      setRunError("Upload a valid CSV first.");
      return;
    }
    setRunError(null);
    setRunning(true);
    setIssues([]);

    if (metrics) {
      setPreviousSnapshot({
        metrics: { ...metrics },
        finishedAt: timestamps.finishedAt,
      });
    } else if (history[0]?.metrics) {
      setPreviousSnapshot({ metrics: { ...history[0].metrics }, finishedAt: history[0].savedAt });
    }

    try {
      const data = await runBenchmarkApi(csvRows);
      setTimestamps({ startedAt: data.startedAt, finishedAt: data.finishedAt });
      setResults(data.results || []);
      setIssues(data.issues || []);

      const m = computeMetrics(data.results || []);
      const cb = computeCategoryBreakdown(data.results || []);
      const entry = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        savedAt: new Date().toISOString(),
        label: `Run · ${new Date().toLocaleString()}`,
        fileName: csvFileName || "dataset.csv",
        startedAt: data.startedAt,
        finishedAt: data.finishedAt,
        metrics: m,
        categoryBreakdown: cb,
        results: data.results,
        issues: data.issues,
      };
      const next = [entry, ...history].slice(0, MAX_HISTORY);
      setHistory(next);
      saveHistory(next);
    } catch (e) {
      setRunError(e.message || "Benchmark failed.");
    } finally {
      setRunning(false);
    }
  };

  const exportCsv = useCallback(() => {
    if (!results?.length) return;
    const blob = new Blob([exportResultsCsv(results, timestamps)], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `phishguard-benchmark-results-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [results, timestamps]);

  const exportPdf = useCallback(() => {
    if (!metrics || !results?.length) return;
    downloadBenchmarkPdf({
      metrics,
      categoryBreakdown,
      results,
      timestamps,
      fileStem: `phishguard-benchmark-${Date.now()}`,
    });
  }, [metrics, categoryBreakdown, results, timestamps]);

  const onSelectHistory = (h) => {
    setResults(h.results || []);
    setTimestamps({ startedAt: h.startedAt, finishedAt: h.finishedAt });
    setIssues(h.issues || []);
    setCsvFileName(h.fileName || "");
    setPreviousSnapshot(null);
  };

  const clearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  return (
    <div className="min-h-screen bg-[#0a0f0d] text-zinc-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.14),transparent_55%)]" />
      <header className="relative border-b border-white/10 bg-black/40 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400/90">Admin</p>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">PhishGuard AI Benchmark Suite</h1>
            <p className="mt-1 max-w-2xl text-sm text-zinc-400">
              Measure and improve scam detection accuracy with real-world datasets.
            </p>
          </div>
          <Link
            to="/app/dashboard"
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:border-emerald-400/40 hover:bg-emerald-500/10"
          >
            Back to app
          </Link>
        </div>
      </header>

      <main className="relative mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        <section className="rounded-3xl border border-white/10 bg-zinc-900/40 p-6 shadow-2xl shadow-black/50 backdrop-blur">
          <h2 className="text-lg font-bold text-white">Secure access</h2>
          <p className="mt-1 text-sm text-zinc-400">
            You are signed in as a platform administrator. Every run is authorised by the server using your
            two-factor session; there is no shared token to manage.
          </p>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-white/10 bg-zinc-900/40 p-6"
          >
            <h2 className="text-lg font-bold text-white">1. Upload CSV</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Columns: <span className="text-emerald-300">type</span>,{" "}
              <span className="text-emerald-300">content</span>, <span className="text-emerald-300">expected</span> (scam
              or safe).
            </p>
            <div className="mt-4">
              <CsvUploadZone disabled={running} onFileSelected={handleFile} fileName={csvFileName} />
            </div>
            {parseError ? (
              <p className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {parseError}
              </p>
            ) : null}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="rounded-3xl border border-white/10 bg-zinc-900/40 p-6"
          >
            <h2 className="text-lg font-bold text-white">2. Run accuracy test</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Each row is analyzed by the same PhishGuard engine as live scans (Express{" "}
              <code className="rounded bg-black/40 px-1 py-0.5 text-zinc-300">/api/analyze</code> pipeline).
            </p>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-zinc-400">
              <li>Predicted <strong className="text-white">scam</strong> when risk level is Suspicious or Dangerous.</li>
              <li>Predicted <strong className="text-white">safe</strong> when risk level is Safe.</li>
              <li>Failed rows are skipped and logged (see issues below).</li>
            </ul>
            <button
              type="button"
              disabled={running || !csvRows?.length}
              onClick={handleRun}
              className="mt-6 inline-flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-6 py-3 text-sm font-black text-black shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {running ? "Running benchmark…" : "Run accuracy test"}
            </button>
            {runError ? (
              <p className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                {runError}
              </p>
            ) : null}
          </motion.div>
        </section>

        {comparison && metrics ? (
          <section className="rounded-3xl border border-emerald-400/20 bg-emerald-500/10 p-6">
            <h3 className="text-lg font-bold text-white">Compared to previous run</h3>
            <p className="mt-1 text-sm text-emerald-100/90">
              Accuracy {comparison.accuracyDelta ? `(${comparison.accuracyDelta})` : ""} · Precision{" "}
              {comparison.precisionDelta ? `(${comparison.precisionDelta})` : ""} · Recall{" "}
              {comparison.recallDelta ? `(${comparison.recallDelta})` : ""}
            </p>
          </section>
        ) : null}

        {timestamps.startedAt ? (
          <p className="text-center text-xs text-zinc-500">
            Last run {new Date(timestamps.finishedAt || timestamps.startedAt).toLocaleString()} ·{" "}
            {timestamps.startedAt !== timestamps.finishedAt ? "completed" : "timestamp"}
          </p>
        ) : null}

        {metrics ? <MetricCards metrics={metrics} /> : null}

        {metrics && categoryBreakdown ? (
          <>
            <BenchmarkCharts metrics={metrics} categoryBreakdown={categoryBreakdown} />
            <CategoryBreakdown categoryBreakdown={categoryBreakdown} />
          </>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!results?.length}
            onClick={exportCsv}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-40"
          >
            Export results CSV
          </button>
          <button
            type="button"
            disabled={!results?.length || !metrics}
            onClick={exportPdf}
            className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/20 disabled:opacity-40"
          >
            Download PDF report
          </button>
        </div>

        {issues?.length ? (
          <section className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
            <h3 className="text-sm font-bold text-amber-100">Issues log ({issues.length})</h3>
            <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-xs text-amber-50/90">
              {issues.slice(0, 40).map((i) => (
                <li key={`${i.rowIndex}-${i.message}`}>
                  Row {i.rowIndex}: {i.message}
                </li>
              ))}
              {issues.length > 40 ? <li>… truncated</li> : null}
            </ul>
          </section>
        ) : null}

        <ResultsTable results={results || []} />

        <BenchmarkHistoryPanel history={history} onSelect={onSelectHistory} onClear={clearHistory} />
      </main>

      <footer className="border-t border-white/10 py-8 text-center text-xs text-zinc-500">
        PhishGuard AI Benchmark Suite · internal accuracy testing
      </footer>
    </div>
  );
}

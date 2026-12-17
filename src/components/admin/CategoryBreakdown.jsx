import { formatAccuracy } from "../../utils/benchmarkMetrics";

export default function CategoryBreakdown({ categoryBreakdown }) {
  if (!categoryBreakdown) return null;

  const rows = ["email", "sms", "url"].map((k) => categoryBreakdown[k]).filter(Boolean);

  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6">
      <h3 className="text-lg font-bold text-white">Category breakdown</h3>
      <p className="mt-1 text-sm text-zinc-400">Accuracy by content type (email, SMS, URL)</p>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {rows.map((c) => (
          <div key={c.label} className="rounded-xl border border-white/10 bg-black/30 p-4">
            <p className="text-sm font-semibold text-emerald-400">{c.label}</p>
            <p className="mt-2 text-3xl font-bold text-white">{formatAccuracy(c.accuracyPct)}</p>
            <p className="mt-1 text-xs text-zinc-500">
              {c.correct}/{c.evaluatedCount} correct · skipped {c.skippedCount}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

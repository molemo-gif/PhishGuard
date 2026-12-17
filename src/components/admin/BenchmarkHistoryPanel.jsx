import { formatAccuracy } from "../../utils/benchmarkMetrics";

export default function BenchmarkHistoryPanel({ history, onSelect, onClear }) {
  if (!history?.length) return null;

  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Saved benchmark history</h3>
          <p className="text-sm text-zinc-400">Last {history.length} runs stored in this browser</p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/5"
        >
          Clear history
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {history.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => onSelect(h)}
            className="flex w-full flex-col rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-left transition hover:border-emerald-500/40 hover:bg-emerald-500/5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-white">{h.label || "Benchmark run"}</p>
              <p className="text-xs text-zinc-500">{new Date(h.savedAt).toLocaleString()}</p>
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Accuracy {formatAccuracy(h.metrics?.accuracyPct)} · {h.metrics?.evaluatedCount || 0} evaluated
              {h.fileName ? ` · ${h.fileName}` : ""}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}

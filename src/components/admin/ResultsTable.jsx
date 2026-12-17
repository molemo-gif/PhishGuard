import { useMemo, useState } from "react";

function CellCorrect({ correct, skipped }) {
  if (skipped) {
    return <span className="text-amber-300">skipped</span>;
  }
  if (correct === true) {
    return <span className="font-semibold text-emerald-400">yes</span>;
  }
  if (correct === false) {
    return <span className="font-semibold text-rose-400">no</span>;
  }
  return <span className="text-zinc-500">—</span>;
}

export default function ResultsTable({ results }) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return results || [];
    return (results || []).filter((r) => {
      const blob = `${r.type} ${r.content} ${r.expected} ${r.predicted} ${r.riskLevel}`.toLowerCase();
      return blob.includes(needle);
    });
  }, [q, results]);

  if (!results?.length) {
    return (
      <div className="rounded-2xl border border-dashed border-white/15 bg-zinc-900/30 p-8 text-center text-sm text-zinc-500">
        Run a benchmark to see per-row results.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-white">Results</h3>
          <p className="text-sm text-zinc-400">Searchable table (shows {filtered.length} of {results.length} rows)</p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search type, content, labels..."
          className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-500 outline-none ring-emerald-500/0 transition focus:ring-2 focus:ring-emerald-500/40 sm:max-w-xs"
        />
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full border-separate border-spacing-y-1 text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-zinc-500">
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Content</th>
              <th className="px-3 py-2">Expected</th>
              <th className="px-3 py-2">Predicted</th>
              <th className="px-3 py-2">Risk</th>
              <th className="px-3 py-2">Correct</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r, idx) => (
              <tr
                key={`${r.rowIndex}-${idx}-${String(r.content).slice(0, 24)}`}
                className="rounded-lg bg-black/25 text-zinc-200"
              >
                <td className="whitespace-nowrap px-3 py-2 font-medium text-emerald-300">{r.type}</td>
                <td className="max-w-md px-3 py-2 text-xs text-zinc-300" title={r.content}>
                  {r.content}
                </td>
                <td className="whitespace-nowrap px-3 py-2">{r.expectedNormalized || r.expected}</td>
                <td className="whitespace-nowrap px-3 py-2">{r.predicted ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2 text-zinc-400">{r.riskLevel ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2">
                  <CellCorrect correct={r.correct} skipped={r.skipped} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

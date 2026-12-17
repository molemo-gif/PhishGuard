import { formatAccuracy, formatPct } from "../../utils/benchmarkMetrics";

function Card({ title, value, hint }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-4 shadow-lg shadow-black/30 backdrop-blur">
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{title}</p>
      <p className="mt-2 text-2xl font-bold text-white">{value}</p>
      {hint ? <p className="mt-1 text-xs text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export default function MetricCards({ metrics }) {
  if (!metrics) return null;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Card title="Total tests" value={metrics.totalRows} hint={`Evaluated: ${metrics.evaluatedCount}`} />
      <Card title="Correct predictions" value={metrics.correct} hint={`Wrong: ${metrics.wrong}`} />
      <Card title="Accuracy" value={formatAccuracy(metrics.accuracyPct)} />
      <Card
        title="Precision / recall"
        value={`${formatPct(metrics.precision)} / ${formatPct(metrics.recall)}`}
        hint="Positive class = scam"
      />
      <Card title="False positives" value={metrics.falsePositives} hint="Safe labeled as scam" />
      <Card title="False negatives" value={metrics.falseNegatives} hint="Scam labeled as safe" />
      <Card title="Predicted scam" value={metrics.predictedScam} hint="Suspicious + Dangerous" />
      <Card title="Predicted safe" value={metrics.predictedSafe} hint="Safe risk level only" />
    </div>
  );
}

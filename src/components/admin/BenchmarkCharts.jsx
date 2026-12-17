import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { formatAccuracy } from "../../utils/benchmarkMetrics";

const GREEN = "#10b981";
const RED = "#f43f5e";
const CYAN = "#22d3ee";

export default function BenchmarkCharts({ metrics, categoryBreakdown }) {
  if (!metrics) return null;

  const accPie = [
    { name: "Correct", value: metrics.correct, color: GREEN },
    { name: "Wrong", value: metrics.wrong, color: RED },
  ].filter((d) => d.value > 0);

  const detData = [
    { name: "Scam", count: metrics.predictedScam, fill: "#f97316" },
    { name: "Safe", count: metrics.predictedSafe, fill: CYAN },
  ];

  const barData = ["email", "sms", "url"].map((k) => {
    const c = categoryBreakdown?.[k];
    return {
      name: c?.label || k,
      accuracy: c && c.evaluatedCount > 0 ? Number(c.accuracyPct.toFixed(2)) : 0,
      evaluated: c?.evaluatedCount || 0,
    };
  });

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4">
        <p className="text-sm font-semibold text-white">Accuracy split</p>
        <p className="text-xs text-zinc-500">Correct vs incorrect (evaluated rows only)</p>
        <div className="mt-4 h-56">
          {metrics.evaluatedCount === 0 ? (
            <p className="text-sm text-zinc-500">No evaluated rows.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={accPie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={2}>
                  {accPie.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, n) => [v, n]}
                  contentStyle={{ background: "#18181b", border: "1px solid #27272a", borderRadius: 8 }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4">
        <p className="text-sm font-semibold text-white">Scam vs safe detections</p>
        <p className="text-xs text-zinc-500">Binary labels from risk level</p>
        <div className="mt-4 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={detData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="name" stroke="#a1a1aa" />
              <YAxis stroke="#a1a1aa" allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: "#18181b", border: "1px solid #27272a", borderRadius: 8 }}
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-zinc-900/50 p-4">
        <p className="text-sm font-semibold text-white">Per-category accuracy</p>
        <p className="text-xs text-zinc-500">% correct within each type</p>
        <div className="mt-4 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
              <XAxis dataKey="name" stroke="#a1a1aa" />
              <YAxis stroke="#a1a1aa" domain={[0, 100]} />
              <Tooltip
                formatter={(val, _n, ctx) => [
                  `${formatAccuracy(val)} (${ctx.payload.evaluated} rows)`,
                  "Accuracy",
                ]}
                contentStyle={{ background: "#18181b", border: "1px solid #27272a", borderRadius: 8 }}
              />
              <Bar dataKey="accuracy" fill={GREEN} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

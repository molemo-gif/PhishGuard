export function normalizeVerdict(raw) {
  if (!raw) return "LIKELY SAFE";
  const s = String(raw).trim().toUpperCase();
  if (s.includes("HIGH") || s.includes("DANGEROUS")) return "HIGH RISK";
  if (s.includes("SUSPICIOUS") || s.includes("MEDIUM")) return "SUSPICIOUS";
  if (s.includes("UNKNOWN") || s.includes("INSUFFICIENT")) return "UNKNOWN";
  return "LIKELY SAFE";
}

/** One place that decides how each verdict looks and reads. */
export const VERDICTS = {
  "HIGH RISK": {
    label: "High risk",
    headline: "This looks like phishing",
    fill: "#ff3b30",
    ink: "text-danger-ink",
    badge: "bg-danger-ink text-white",
  },
  SUSPICIOUS: {
    label: "Suspicious",
    headline: "Be careful with this one",
    fill: "#ff9500",
    ink: "text-warning-ink",
    badge: "bg-parchment text-warning-ink",
  },
  "LIKELY SAFE": {
    label: "Looks safe",
    headline: "No warning signs found",
    fill: "#34c759",
    ink: "text-success-ink",
    badge: "bg-parchment text-success-ink",
  },
  UNKNOWN: {
    label: "Unclear",
    headline: "Not enough to go on",
    fill: "#8e8e93",
    ink: "text-muted",
    badge: "bg-parchment text-muted",
  },
};

export default function RiskBadge({ level, verdict }) {
  const cfg = VERDICTS[normalizeVerdict(verdict || level)];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold ${cfg.badge}`}>
      <span className="h-2 w-2 rounded-full" style={{ background: cfg.fill }} />
      {cfg.label}
    </span>
  );
}

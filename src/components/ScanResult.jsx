import { useEffect, useState } from "react";
import Icon from "./Icon.jsx";
import { VERDICTS, normalizeVerdict } from "./RiskBadge.jsx";

function ScoreRing({ score, color }) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const [shown, setShown] = useState(0);

  // Animate from 0 to the score once the ring is on screen.
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(score));
    return () => cancelAnimationFrame(id);
  }, [score]);

  return (
    <div className="relative h-[112px] w-[112px] shrink-0" role="img" aria-label={`Risk score ${score} out of 100`}>
      <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
        <circle cx="56" cy="56" r={radius} fill="none" stroke="#f0f0f0" strokeWidth="8" />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.max(shown, score > 0 ? 3 : 0) / 100)}
          style={{ transition: "stroke-dashoffset 700ms ease-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[32px] font-bold leading-none tracking-tight">{score}</span>
        <span className="mt-1 text-[11px] text-muted">of 100</span>
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="card" aria-busy="true">
      <div className="flex items-center gap-3 text-primary">
        <span className="pg-spinner" />
        <p className="text-[17px] font-semibold text-ink">Checking for warning signs…</p>
      </div>
      <div className="mt-6 flex items-center gap-6">
        <div className="pg-skeleton h-[112px] w-[112px] rounded-full" />
        <div className="flex-1 space-y-3">
          <div className="pg-skeleton h-6 w-2/3" />
          <div className="pg-skeleton h-4 w-full" />
          <div className="pg-skeleton h-4 w-4/5" />
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section>
      <h3 className="mb-2 px-1 text-[15px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Detail({ label, value, mono = true }) {
  if (value == null || value === "") return null;
  return (
    <div className="px-5 py-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className={`mt-0.5 break-all text-[15px] ${mono ? "font-mono text-[14px]" : ""}`}>{value}</dd>
    </div>
  );
}

function buildSummary(verdictCfg, score, explanation, signals, tips) {
  const lines = [`PhishGuard: ${verdictCfg.label} (${score}/100)`, explanation];
  if (signals.length) lines.push("", "What we found:", ...signals.map((s) => `- ${s}`));
  if (tips.length) lines.push("", "What to do:", ...tips.map((t) => `- ${t}`));
  return lines.filter((l) => l !== undefined).join("\n");
}

export default function ScanResult({ result, loading }) {
  const [copied, setCopied] = useState(false);

  if (loading) return <Skeleton />;
  if (!result) return null;

  const key = normalizeVerdict(result.verdict || result.risk_level || result.riskLevel);
  const cfg = VERDICTS[key];
  const score = Math.round(result.risk_score ?? result.score ?? 0);
  const signals = result.signals || result.reasons || [];
  const positives = result.positive_indicators || [];
  const limits = result.unavailable_checks || [];
  const tips = result.safety_tips || result.safetyTips || [];
  const tech = result.technical || {};
  const when = result.timestamp ? new Date(result.timestamp) : new Date();

  const extracted = tech.extracted_urls?.length ? tech.extracted_urls : tech.urls_found || [];
  const hasTech =
    tech.url || tech.hostname || tech.sender || tech.reply_to || tech.sender_domain || extracted.length;

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(buildSummary(cfg, score, result.explanation || "", signals, tips));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: nothing else to do */
    }
  }

  return (
    <div className="space-y-6">
      <div className="card">
        <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:items-center sm:text-left">
          <ScoreRing score={score} color={cfg.fill} />
          <div className="min-w-0 flex-1">
            <h2 className={`text-[28px] ${cfg.ink}`}>{cfg.headline}</h2>
            {result.explanation ? <p className="mt-2 text-[17px] text-ink/90">{result.explanation}</p> : null}
            <p className="mt-2 flex items-center justify-center gap-1.5 text-[13px] text-muted sm:justify-start">
              <Icon name="clock" size={14} />
              Checked {when.toLocaleString()}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2 border-t border-soft pt-4 sm:justify-start">
          <button type="button" onClick={copySummary} className="btn btn-ghost btn-sm">
            <Icon name={copied ? "check" : "copy"} size={16} />
            {copied ? "Copied" : "Copy summary"}
          </button>
        </div>
      </div>

      {signals.length > 0 ? (
        <Section title={`What we found (${signals.length})`}>
          <ul className="group">
            {signals.map((s, i) => (
              <li key={i} className="flex items-start gap-3 px-5 py-3.5 text-[15px]">
                <Icon name="alert" size={18} className={`mt-0.5 ${cfg.ink}`} />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {positives.length > 0 ? (
        <Section title="What looks fine">
          <ul className="group">
            {positives.map((s, i) => (
              <li key={i} className="flex items-start gap-3 px-5 py-3.5 text-[15px]">
                <Icon name="check" size={18} className="mt-0.5 text-success-ink" />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {tips.length > 0 ? (
        <Section title="What to do">
          <ol className="group">
            {tips.map((t, i) => (
              <li key={i} className={`px-5 py-3.5 text-[15px] ${i === 0 ? "font-semibold" : ""}`}>
                {t}
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      {hasTech ? (
        <details className="group-details">
          <summary className="flex list-none items-center justify-between rounded-[14px] border border-hairline bg-white px-5 py-3.5 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
            Technical details
            <Icon name="chevron" size={18} className="text-muted" />
          </summary>
          <dl className="group mt-2">
            <Detail label="Sender" value={tech.sender} />
            <Detail label="Sender domain" value={tech.sender_domain} />
            <Detail label="Reply-to" value={tech.reply_to} />
            <Detail label="Address" value={tech.url} />
            <Detail label="Host" value={tech.hostname} />
            {typeof tech.uses_https === "boolean" ? (
              <Detail label="Encrypted (HTTPS)" value={tech.uses_https ? "Yes" : "No"} mono={false} />
            ) : null}
            {extracted.length ? <Detail label={`Links found (${extracted.length})`} value={extracted.join("\n")} /> : null}
          </dl>
        </details>
      ) : null}

      {limits.length > 0 ? (
        <p className="flex items-start gap-2 px-1 text-[13px] text-muted">
          <Icon name="info" size={16} className="mt-0.5" />
          <span>{limits.join(" ")}</span>
        </p>
      ) : null}
    </div>
  );
}

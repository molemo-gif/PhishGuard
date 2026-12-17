import { Link } from "react-router-dom";
import BrandLogo from "../../components/BrandLogo.jsx";
import Icon from "../../components/Icon.jsx";

const POINTS = [
  "Clear verdicts with plain-English reasons",
  "Check messages, links and emails in seconds",
  "The text you paste is never stored",
];

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-sidebar p-12 text-white lg:flex">
        <Link to="/" className="no-underline" aria-label="PhishGuard home"><BrandLogo light /></Link>
        <div>
          <h2 className="max-w-md text-[40px] leading-[1.08] text-white">Stay one step ahead of phishing.</h2>
          <ul className="mt-8 grid gap-4">
            {POINTS.map((p) => (
              <li key={p} className="flex items-center gap-3 text-[16px] text-white/80">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand/25 text-brand"><Icon name="check" size={15} strokeWidth={2.4} /></span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[13px] text-white/50">Cybersecurity made accessible to everyone.</p>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-5 py-12">
        <div className="w-full max-w-[420px]">
          <Link to="/" className="mb-8 inline-block no-underline lg:hidden" aria-label="PhishGuard home"><BrandLogo /></Link>
          <h1 className="text-[32px]">{title}</h1>
          {subtitle ? <p className="mt-2 text-[16px] text-muted">{subtitle}</p> : null}
          <div className="mt-8">{children}</div>
          {footer ? <p className="mt-8 text-center text-[15px] text-muted">{footer}</p> : null}
        </div>
      </main>
    </div>
  );
}

export function Field({ id, label, hint, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {hint && !error ? <p className="hint mt-1.5">{hint}</p> : null}
      {error ? <p className="mt-1.5 text-[13px] text-danger-ink" role="alert">{error}</p> : null}
    </div>
  );
}

export function FormAlert({ tone = "error", children }) {
  if (!children) return null;
  const styles =
    tone === "error"
      ? "border-danger/40 text-danger-ink"
      : "border-brand/40 bg-mint text-ink";
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-[14px] border bg-white px-4 py-3 text-[15px] ${styles}`}>
      <Icon name={tone === "error" ? "alert" : "check"} size={18} className="mt-0.5" />
      <span>{children}</span>
    </div>
  );
}

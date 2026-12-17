import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.jsx";
import { formatResetDate, usageState, useUsage } from "../app/UsageContext.jsx";
import Icon from "../components/Icon.jsx";
import ScanRow from "../components/ScanRow.jsx";
import { supabase } from "../lib/supabase.js";
import { usePageTitle } from "../lib/usePageTitle.js";
import { RECENT_COLUMNS } from "../utils/scanMapping.js";

const ACTIONS = [
  { mode: "message", title: "Check a message", text: "SMS, WhatsApp or chat", icon: "message" },
  { mode: "link", title: "Check a link", text: "Without opening it", icon: "link" },
  { mode: "email", title: "Check an email", text: "Sender, links and wording", icon: "mail" },
];

export default function DashboardPage() {
  usePageTitle("Dashboard");
  const { user, profile } = useAuth();
  const { usage } = useUsage();
  const [recent, setRecent] = useState(null);
  const s = usageState(usage);
  const first = (profile?.full_name || "").trim().split(" ")[0];

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("scans")
      .select(RECENT_COLUMNS)
      .eq("user_id", user.id)
      .is("organisation_id", null)
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(5)
      .then(({ data, error }) => !cancelled && setRecent(error ? [] : data || []));
    return () => { cancelled = true; };
  }, [user.id]);

  return (
    <div className="page-wide">
      <h1 className="text-[34px] sm:text-[40px]">{first ? `Welcome back, ${first}` : "Welcome back"}</h1>
      <p className="mt-2 text-[17px] text-muted">Paste something suspicious and find out if it's a scam.</p>

      <div className="mt-8 grid gap-5 md:grid-cols-[1.1fr_1fr]">
        <section className="card" aria-labelledby="usage-h">
          <div className="flex items-center justify-between">
            <h2 id="usage-h" className="text-[19px]">This month</h2>
            {usage ? <span className="rounded-full bg-mint px-3 py-1 text-[13px] font-semibold text-primary">{usage.plan_name}</span> : null}
          </div>
          {usage ? (
            <>
              <p className="mt-4 text-[44px] font-bold leading-none tracking-tight text-ink">
                {s.limit == null ? "∞" : s.remaining}
                <span className="ml-2 text-[16px] font-normal text-muted">{s.limit == null ? "unlimited scans" : `scan${s.remaining === 1 ? "" : "s"} left`}</span>
              </p>
              {s.limit != null ? (
                <>
                  <div className={`meter mt-5 ${s.tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={s.limit} aria-valuenow={s.used} aria-label="Scans used this month"><span style={{ width: `${s.pct}%` }} /></div>
                  <p className="mt-2 text-[13px] text-muted">{s.used} of {s.limit} used · resets on {formatResetDate(usage)}</p>
                </>
              ) : null}
              {s.limit != null && s.remaining === 0 ? (
                <Link to="/app/billing" className="btn btn-primary btn-sm mt-5">See upgrade options</Link>
              ) : null}
            </>
          ) : (
            <div className="mt-6 grid gap-3" aria-hidden="true"><div className="h-10 w-1/2 animate-pulse rounded bg-soft" /><div className="h-2 animate-pulse rounded bg-soft" /></div>
          )}
        </section>

        <section className="card" aria-labelledby="quick-h">
          <h2 id="quick-h" className="text-[19px]">Start a check</h2>
          <div className="mt-3 grid gap-1">
            {ACTIONS.map((a) => (
              <Link key={a.mode} to={`/app/scanner${a.mode === "message" ? "" : `?mode=${a.mode}`}`} className="flex items-center gap-4 rounded-[14px] px-3 py-3 no-underline hover:bg-parchment">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mint text-primary"><Icon name={a.icon} size={18} /></span>
                <span className="flex-1"><span className="block text-[16px] font-semibold text-ink">{a.title}</span><span className="block text-[13px] text-muted">{a.text}</span></span>
                <Icon name="arrow" size={16} className="text-muted" />
              </Link>
            ))}
          </div>
        </section>
      </div>

      <section className="card mt-5" aria-labelledby="recent-h">
        <div className="flex items-center justify-between">
          <h2 id="recent-h" className="text-[19px]">Recent checks</h2>
          {recent?.length ? <Link to="/app/history" className="link text-[14px]">View all</Link> : null}
        </div>
        <div className="mt-3">
          {recent === null ? (
            <div className="grid gap-3" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-[14px] bg-soft" />)}</div>
          ) : recent.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-[16px] text-ink">No checks yet.</p>
              <p className="mt-1 text-[14px] text-muted">Your results will appear here after your first scan.</p>
              <Link to="/app/scanner" className="btn btn-primary btn-sm mt-5">Run your first scan</Link>
            </div>
          ) : (
            recent.map((scan) => <ScanRow key={scan.id} scan={scan} />)
          )}
        </div>
      </section>
    </div>
  );
}

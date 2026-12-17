import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatResetDate, usageState, useUsage } from "../app/UsageContext.jsx";
import Icon from "../components/Icon.jsx";
import { supabase } from "../lib/supabase.js";
import { usePageTitle } from "../lib/usePageTitle.js";

const money = (cents, currency) => {
  if (cents == null) return "Custom";
  const symbol = currency === "ZAR" ? "R" : `${currency} `;
  return `${symbol}${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
};

export default function BillingPage() {
  usePageTitle("Plan & billing");
  const { usage } = useUsage();
  const [plans, setPlans] = useState([]);
  const s = usageState(usage);

  useEffect(() => {
    supabase.from("plans").select("code,name,description,price_cents,currency,monthly_scan_limit,billing_interval").order("sort_order").then(({ data }) => setPlans(data || []));
  }, []);

  return (
    <div className="page grid gap-6">
      <div>
        <h1 className="text-[34px] sm:text-[40px]">Plan & billing</h1>
        <p className="mt-2 text-[17px] text-muted">See your plan and what's included.</p>
      </div>

      {usage ? (
        <section className="card">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-wider text-muted">Current plan</p>
              <p className="mt-1 text-[28px] font-bold text-ink">{usage.plan_name}</p>
            </div>
            <p className="text-[15px] text-muted">{money(usage.price_cents, usage.currency)}{usage.price_cents ? " per month" : ""}</p>
          </div>
          {s.limit != null ? (
            <>
              <div className={`meter mt-5 ${s.tone}`}><span style={{ width: `${s.pct}%` }} /></div>
              <p className="mt-2 text-[14px] text-muted">{s.used} of {s.limit} scans used · resets on {formatResetDate(usage)}</p>
            </>
          ) : <p className="mt-4 text-[14px] text-muted">No monthly scan limit.</p>}
          {usage.current_period_end ? <p className="mt-2 text-[14px] text-muted">Renews or ends on {new Date(usage.current_period_end).toLocaleDateString()}{usage.cancel_at_period_end ? " (cancelled)" : ""}.</p> : null}
        </section>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        {plans.map((p) => {
          const current = usage?.plan_code === p.code;
          return (
            <section key={p.code} className={`card ${current ? "!border-brand" : ""}`}>
              <div className="flex items-center justify-between">
                <h2 className="text-[22px]">{p.name}</h2>
                {current ? <span className="rounded-full bg-mint px-3 py-1 text-[13px] font-semibold text-primary">Your plan</span> : null}
              </div>
              <p className="mt-3 text-[34px] font-bold tracking-tight text-ink">{money(p.price_cents, p.currency)}<span className="ml-1 text-[15px] font-normal text-muted">{p.price_cents ? "/ month" : ""}</span></p>
              <ul className="mt-4 grid gap-2.5 text-[15px] text-muted">
                <li className="flex gap-2.5"><Icon name="check" size={17} className="mt-0.5 text-brand" />{p.monthly_scan_limit == null ? "Unlimited" : p.monthly_scan_limit} scans per month</li>
                <li className="flex gap-2.5"><Icon name="check" size={17} className="mt-0.5 text-brand" />Links, emails and messages</li>
                <li className="flex gap-2.5"><Icon name="check" size={17} className="mt-0.5 text-brand" />Clear reports and scan history</li>
              </ul>
              {!current && p.price_cents > 0 ? (
                <div className="mt-6">
                  <button type="button" className="btn btn-primary w-full" disabled>Online payments opening soon</button>
                  <p className="mt-2 text-center text-[13px] text-muted">Want {p.name} early? <Link to="/contact?topic=billing" className="link">Contact us</Link>.</p>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
      <p className="text-[13px] text-muted">Business and education plans are arranged with our team. <Link to="/contact?topic=business" className="link">Get in touch</Link>.</p>
    </div>
  );
}

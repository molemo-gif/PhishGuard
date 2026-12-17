import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider.jsx";
import { PrefsProvider } from "../../app/PrefsContext.jsx";
import { UsageProvider, formatResetDate, usageState, useUsage } from "../../app/UsageContext.jsx";
import BrandLogo from "../BrandLogo.jsx";
import Icon from "../Icon.jsx";

const NAV = [
  { to: "/app/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/app/scanner", label: "Scanner", icon: "scan" },
  { to: "/app/history", label: "History", icon: "clock" },
  { to: "/app/billing", label: "Plan & billing", icon: "card" },
  { to: "/app/settings", label: "Settings", icon: "settings" },
];

function NavList({ onNavigate }) {
  const { platformRole } = useAuth();
  const items = platformRole ? [...NAV, { to: "/app/admin/benchmark", label: "Benchmark", icon: "chart" }] : NAV;
  return (
    <nav aria-label="Main" className="grid gap-1">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to} className="nav-link" onClick={onNavigate}>
          <Icon name={item.icon} size={19} />
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

function UsageMini() {
  const { usage } = useUsage();
  if (!usage) return null;
  const s = usageState(usage);
  return (
    <Link to="/app/billing" className="block rounded-xl bg-white/[0.06] p-3.5 no-underline hover:bg-white/10">
      <div className="flex items-baseline justify-between text-[13px] text-white/70">
        <span>{usage.plan_name} plan</span>
        <span>{s.limit == null ? "Unlimited" : `${s.used}/${s.limit}`}</span>
      </div>
      {s.limit != null ? (
        <div className={`meter mt-2 !bg-white/15 ${s.tone}`}><span style={{ width: `${s.pct}%` }} /></div>
      ) : null}
      <p className="mt-2 text-[12px] text-white/60">
        {s.limit == null ? "No monthly limit" : `${s.remaining} scan${s.remaining === 1 ? "" : "s"} left · resets ${formatResetDate(usage)}`}
      </p>
    </Link>
  );
}

function AccountBox() {
  const { profile, user, signOut } = useAuth();
  const name = profile?.full_name || user?.email || "Account";
  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3 px-1">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-[14px] font-semibold text-white">
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-semibold text-white">{name}</span>
          <span className="block truncate text-[12px] text-white/60">{user?.email}</span>
        </span>
      </div>
      <button type="button" className="nav-link w-full text-left" onClick={signOut}>
        <Icon name="logout" size={19} /> Sign out
      </button>
    </div>
  );
}

export default function AppShell() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  return (
    <PrefsProvider>
      <UsageProvider>
        <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
          <a href="#main" className="skip-link">Skip to content</a>

          {/* Desktop sidebar */}
          <aside className="sticky top-0 hidden h-screen flex-col justify-between gap-6 bg-sidebar p-5 lg:flex">
            <div className="grid gap-8">
              <Link to="/app/dashboard" aria-label="PhishGuard dashboard" className="px-1 no-underline"><BrandLogo light /></Link>
              <NavList />
            </div>
            <div className="grid gap-4">
              <UsageMini />
              <AccountBox />
            </div>
          </aside>

          <div className="flex min-h-screen min-w-0 flex-col">
            {/* Mobile top bar */}
            <header className="sticky top-0 z-40 flex h-14 items-center justify-between bg-sidebar px-4 lg:hidden">
              <Link to="/app/dashboard" className="no-underline"><BrandLogo light size={30} /></Link>
              <button type="button" className="rounded-lg p-2 text-white" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}>
                <Icon name={open ? "close" : "menu"} size={24} />
              </button>
            </header>
            {open ? (
              <div className="fixed inset-x-0 bottom-0 top-14 z-30 overflow-y-auto bg-sidebar p-5 lg:hidden">
                <div className="grid gap-6">
                  <NavList onNavigate={() => setOpen(false)} />
                  <UsageMini />
                  <AccountBox />
                </div>
              </div>
            ) : null}

            <main id="main" className="flex-1 pb-16 pt-8 sm:pt-12">
              <Outlet />
            </main>

            <footer className="border-t border-hairline bg-white py-6">
              <div className="page-wide text-[12px] leading-relaxed text-muted">
                <p>
                  PhishGuard checks what you paste using built-in rules and shows its reasoning. The full text you paste is
                  not stored. Rules can miss new scams, so treat results as a second opinion and, when in doubt, contact the
                  sender through an official channel.
                </p>
              </div>
            </footer>
          </div>
        </div>
      </UsageProvider>
    </PrefsProvider>
  );
}

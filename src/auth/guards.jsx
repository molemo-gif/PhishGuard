import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider.jsx";
import { supabaseConfigured } from "../lib/supabase.js";

export function FullPageSpinner({ label = "Loading…" }) {
  return (
    <div className="flex min-h-screen items-center justify-center gap-3 text-muted" role="status">
      <span className="pg-spinner" /> {label}
    </div>
  );
}

/** Everything under /app requires a signed-in user. (The database enforces this too; this is just the UX.) */
export function RequireAuth() {
  const { session, loading, mfaPending } = useAuth();
  const location = useLocation();
  if (!supabaseConfigured) return <ConfigMissing />;
  if (loading) return <FullPageSpinner />;
  const from = location.pathname + location.search;
  if (!session) return <Navigate to="/login" replace state={{ from }} />;
  if (mfaPending) return <Navigate to="/login/mfa" replace state={{ from }} />;
  return <Outlet />;
}

/** Signed-in users are sent into the app instead of seeing login/signup again. */
export function RedirectIfAuthed() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageSpinner />;
  if (session) return <Navigate to={location.state?.from || "/app/dashboard"} replace />;
  return <Outlet />;
}

/** Platform administrators only. The server and database re-check this; the UI check is convenience. */
export function RequireAdmin({ children }) {
  const { platformRole, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!platformRole) {
    return (
      <div className="page py-16 text-center">
        <h1 className="text-[32px]">Administrators only</h1>
        <p className="mx-auto mt-3 max-w-md text-muted">
          This area needs an administrator account that is signed in with two-factor authentication.
        </p>
        <Link to="/app/settings" className="btn btn-primary mt-6">Go to security settings</Link>
      </div>
    );
  }
  return children;
}

export function ConfigMissing() {
  return (
    <div className="page py-20 text-center">
      <h1 className="text-[28px]">PhishGuard isn't connected yet</h1>
      <p className="mx-auto mt-3 max-w-lg text-muted">
        Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to your environment
        (see <code>.env.example</code>), then restart.
      </p>
    </div>
  );
}

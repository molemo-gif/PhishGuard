import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { usePageTitle } from "../../lib/usePageTitle.js";
import AuthLayout, { Field, FormAlert } from "./AuthLayout.jsx";

export function friendlyAuthError(error) {
  const m = (error?.message || "").toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match. Please try again.";
  if (m.includes("email not confirmed")) return "Please confirm your email first. Check your inbox for the link we sent.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a few minutes and try again.";
  if (m.includes("password") && m.includes("least")) return "Your password is too short. Use at least 8 characters.";
  if (m.includes("already registered")) return "An account with this email already exists. Try logging in instead.";
  return error?.message || "Something went wrong. Please try again.";
}

export default function LoginPage() {
  usePageTitle("Log in");
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [resent, setResent] = useState(false);
  const from = location.state?.from || "/app/dashboard";

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setNeedsConfirm(false);
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (err) {
      setNeedsConfirm((err.message || "").toLowerCase().includes("not confirmed"));
      return setError(friendlyAuthError(err));
    }
    navigate(from, { replace: true }); // two-factor, if enabled, is requested by the route guard
  }

  async function resend() {
    const { error: err } = await supabase.auth.resend({ type: "signup", email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
    if (err) setError(friendlyAuthError(err));
    else setResent(true);
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to check messages, links and emails."
      footer={<>New to PhishGuard? <Link to="/signup" className="link">Create a free account</Link></>}
    >
      <form onSubmit={submit} className="grid gap-5" noValidate>
        {params.get("confirmed") ? <FormAlert tone="ok">Email confirmed. You can log in now.</FormAlert> : null}
        {params.get("reset") ? <FormAlert tone="ok">Password updated. Log in with your new password.</FormAlert> : null}
        <Field id="email" label="Email">
          <input id="email" type="email" className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        </Field>
        <Field id="password" label="Password">
          <input id="password" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
        </Field>
        <div className="-mt-2 text-right text-[14px]"><Link to="/forgot-password" className="link">Forgot password?</Link></div>
        <FormAlert>{error}</FormAlert>
        {needsConfirm ? (
          <button type="button" className="btn btn-outline btn-sm justify-self-start" onClick={resend} disabled={resent}>
            {resent ? "Confirmation email sent" : "Resend confirmation email"}
          </button>
        ) : null}
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? (<><span className="pg-spinner" />Logging in…</>) : "Log in"}
        </button>
      </form>
    </AuthLayout>
  );
}

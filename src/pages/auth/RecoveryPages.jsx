import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { usePageTitle } from "../../lib/usePageTitle.js";
import { FullPageSpinner } from "../../auth/guards.jsx";
import AuthLayout, { Field, FormAlert } from "./AuthLayout.jsx";
import { friendlyAuthError } from "./LoginPage.jsx";

export function ForgotPasswordPage() {
  usePageTitle("Reset password");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Enter a valid email address.");
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (err && /rate|too many/i.test(err.message)) return setError(friendlyAuthError(err));
    setSent(true); // same message whether or not the address has an account
  }

  return (
    <AuthLayout title="Reset your password" subtitle="We'll email you a link to choose a new one." footer={<Link to="/login" className="link">Back to log in</Link>}>
      {sent ? (
        <FormAlert tone="ok">If an account exists for {email.trim()}, a reset link is on its way. It can take a few minutes.</FormAlert>
      ) : (
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <Field id="email" label="Email">
            <input id="email" type="email" className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
          </Field>
          <FormAlert>{error}</FormAlert>
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  usePageTitle("Choose a new password");
  const navigate = useNavigate();
  const [ready, setReady] = useState(null); // null = checking, true = has recovery session, false = invalid link
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => !cancelled && setReady(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY" || s) setReady(true);
    });
    return () => { cancelled = true; data.subscription.unsubscribe(); };
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password.length > 72) return setError("Use 72 characters or fewer.");
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setBusy(false);
      return setError(friendlyAuthError(err));
    }
    await supabase.auth.signOut();
    navigate("/login?reset=1", { replace: true });
  }

  if (ready === null) return <FullPageSpinner />;
  if (!ready) {
    return (
      <AuthLayout title="Link expired" subtitle="This reset link is invalid or has expired." footer={<Link to="/login" className="link">Back to log in</Link>}>
        <Link to="/forgot-password" className="btn btn-primary w-full">Request a new link</Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Choose a new password" subtitle="Pick something you don't use anywhere else.">
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <Field id="password" label="New password" hint="At least 8 characters.">
          <input id="password" type="password" className="input" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
        </Field>
        <FormAlert>{error}</FormAlert>
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Update password"}</button>
      </form>
    </AuthLayout>
  );
}

/** Landing page for email-confirmation links. The Supabase client completes the sign-in from the URL itself. */
export function AuthCallbackPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) navigate("/app/dashboard", { replace: true });
      else navigate("/login?confirmed=1", { replace: true }); // confirmed on another device/browser: just log in
    });
    return () => { cancelled = true; };
  }, [navigate]);
  if (params.get("error_description")) {
    return (
      <AuthLayout title="That link didn't work" subtitle={params.get("error_description")} footer={<Link to="/login" className="link">Back to log in</Link>}>
        <Link to="/forgot-password" className="btn btn-outline w-full">Get a new link</Link>
      </AuthLayout>
    );
  }
  return <FullPageSpinner label="Signing you in…" />;
}

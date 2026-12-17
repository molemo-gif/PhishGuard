import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider.jsx";
import { supabase } from "../../lib/supabase.js";
import { usePageTitle } from "../../lib/usePageTitle.js";
import { FullPageSpinner } from "../../auth/guards.jsx";
import AuthLayout, { Field, FormAlert } from "./AuthLayout.jsx";

/** Second step of login for accounts with an authenticator app. */
export default function MfaChallengePage() {
  usePageTitle("Two-factor sign-in");
  const { session, loading, mfaPending, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [factorId, setFactorId] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const from = location.state?.from || "/app/dashboard";

  useEffect(() => {
    if (!session) return;
    supabase.auth.mfa.listFactors().then(({ data }) => setFactorId(data?.totp?.[0]?.id ?? "none"));
  }, [session]);

  useEffect(() => {
    if (!loading && session && !mfaPending) navigate(from, { replace: true });
  }, [loading, session, mfaPending, navigate, from]);

  if (loading) return <FullPageSpinner />;
  if (!session) {
    navigate("/login", { replace: true });
    return null;
  }

  async function submit(e) {
    e.preventDefault();
    if (busy || !factorId || factorId === "none") return;
    if (!/^\d{6}$/.test(code.trim())) return setError("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setError("");
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (err) return setError("That code didn't work. Check your app and try again.");
    navigate(from, { replace: true });
  }

  return (
    <AuthLayout title="Two-factor sign-in" subtitle="Open your authenticator app and enter the 6-digit code for PhishGuard." footer={<button type="button" className="link" onClick={signOut}>Use a different account</button>}>
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <Field id="code" label="6-digit code">
          <input id="code" className="input tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} disabled={busy} autoFocus />
        </Field>
        <FormAlert>{error}</FormAlert>
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !factorId}>{busy ? "Verifying…" : "Verify"}</button>
      </form>
    </AuthLayout>
  );
}

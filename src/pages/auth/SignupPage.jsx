import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { usePageTitle } from "../../lib/usePageTitle.js";
import AuthLayout, { Field, FormAlert } from "./AuthLayout.jsx";
import { friendlyAuthError } from "./LoginPage.jsx";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function SignupPage() {
  usePageTitle("Create your account");
  const [params] = useSearchParams();
  const planIntent = params.get("plan") === "personal" ? "personal" : "free";
  const [form, setForm] = useState({ name: "", email: "", password: "", agree: false });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const next = {};
    if (!form.name.trim()) next.name = "Enter your name.";
    if (!EMAIL_RE.test(form.email.trim())) next.email = "Enter a valid email address.";
    if (form.password.length < 8) next.password = "Use at least 8 characters.";
    else if (form.password.length > 72) next.password = "Use 72 characters or fewer.";
    if (!form.agree) next.agree = "Please accept the terms and privacy policy to continue.";
    setErrors(next);
    setServerError("");
    if (Object.keys(next).length) return;

    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: form.email.trim(),
      password: form.password,
      options: {
        data: { full_name: form.name.trim(), plan_intent: planIntent },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setBusy(false);
    if (error) return setServerError(friendlyAuthError(error));
    // With email confirmation on there is no session yet; show the "check your inbox" state.
    if (!data.session) setSentTo(form.email.trim());
    // (If confirmation is off, onAuthStateChange signs the user in and the route guard moves them into the app.)
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your inbox" subtitle={`We've sent a confirmation link to ${sentTo}.`} footer={<Link to="/login" className="link">Back to log in</Link>}>
        <FormAlert tone="ok">Click the link in the email to activate your account. If it doesn't arrive in a few minutes, check your spam folder. If you already have an account, try logging in or resetting your password.</FormAlert>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle={planIntent === "personal" ? "Start free today. You can upgrade to Personal (R50/month) from your account." : "Free forever: 5 scans every month, no card needed."}
      footer={<>Already have an account? <Link to="/login" className="link">Log in</Link></>}
    >
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <Field id="name" label="Full name" error={errors.name}>
          <input id="name" className="input" autoComplete="name" value={form.name} onChange={set("name")} disabled={busy} maxLength={120} />
        </Field>
        <Field id="email" label="Email" error={errors.email}>
          <input id="email" type="email" className="input" autoComplete="email" value={form.email} onChange={set("email")} disabled={busy} maxLength={254} />
        </Field>
        <Field id="password" label="Password" hint="At least 8 characters." error={errors.password}>
          <input id="password" type="password" className="input" autoComplete="new-password" value={form.password} onChange={set("password")} disabled={busy} />
        </Field>
        <div>
          <label className="flex items-start gap-3 text-[14px] text-muted">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-[#087a50]" checked={form.agree} onChange={set("agree")} disabled={busy} />
            <span>I agree to the <Link to="/terms" target="_blank" className="link">Terms of Service</Link> and <Link to="/privacy" target="_blank" className="link">Privacy Policy</Link>.</span>
          </label>
          {errors.agree ? <p className="mt-1.5 text-[13px] text-danger-ink" role="alert">{errors.agree}</p> : null}
        </div>
        <FormAlert>{serverError}</FormAlert>
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? (<><span className="pg-spinner" />Creating account…</>) : "Create account"}
        </button>
      </form>
    </AuthLayout>
  );
}

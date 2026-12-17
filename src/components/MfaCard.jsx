import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import Icon from "./Icon.jsx";

/** Authenticator-app (TOTP) two-factor setup. Required for platform administrators; optional for everyone else. */
export default function MfaCard() {
  const [factors, setFactors] = useState(null);
  const [enroll, setEnroll] = useState(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setFactors(data?.totp ?? []); // verified authenticator factors only
  }, []);
  useEffect(() => { load(); }, [load]);

  async function start() {
    setBusy(true); setError(""); setNotice("");
    const { data, error: err } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16)}` });
    setBusy(false);
    if (err) return setError("We couldn't start setup. Please try again.");
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode("");
  }

  async function verify(e) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from your app.");
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.id, code });
    setBusy(false);
    if (err) return setError("That code didn't work. Check your app and try again.");
    setEnroll(null); setNotice("Two-factor authentication is on."); load();
  }

  async function cancel() {
    if (enroll) await supabase.auth.mfa.unenroll({ factorId: enroll.id });
    setEnroll(null); setError("");
  }

  async function disable(id) {
    setBusy(true); setError("");
    const { error: err } = await supabase.auth.mfa.unenroll({ factorId: id });
    setBusy(false);
    if (err) return setError("We couldn't turn it off. Sign in again with your code, then retry.");
    setNotice("Two-factor authentication is off."); load();
  }

  const enabled = factors?.length > 0;
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[16px] font-semibold text-ink">Two-factor authentication</p>
          <p className="mt-1 max-w-md text-[14px] text-muted">Add a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) to protect your account.</p>
        </div>
        {factors === null ? null : enabled ? (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-mint px-3 py-1 text-[13px] font-semibold text-primary"><Icon name="check" size={14} /> On</span>
        ) : null}
      </div>

      {enroll ? (
        <form onSubmit={verify} className="mt-5 grid max-w-sm gap-4 rounded-[14px] border border-hairline p-4">
          <p className="text-[14px] text-muted">1. Scan this QR code with your authenticator app.</p>
          <img src={enroll.qr} alt="QR code for your authenticator app" width={176} height={176} className="rounded-lg border border-hairline" />
          <p className="break-all text-[12px] text-muted">Can't scan? Enter this key: <code className="select-all text-ink">{enroll.secret}</code></p>
          <label htmlFor="mfa-code" className="label !mb-0">2. Enter the 6-digit code</label>
          <input id="mfa-code" className="input tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <div className="flex gap-3">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Turn on</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={cancel}>Cancel</button>
          </div>
        </form>
      ) : factors === null ? null : enabled ? (
        <button type="button" className="btn btn-danger btn-sm mt-4" onClick={() => disable(factors[0].id)} disabled={busy}>Turn off</button>
      ) : (
        <button type="button" className="btn btn-outline btn-sm mt-4" onClick={start} disabled={busy}>Set up</button>
      )}
      {error ? <p role="alert" className="mt-3 text-[14px] text-danger-ink">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 text-[14px] text-primary">{notice}</p> : null}
    </div>
  );
}

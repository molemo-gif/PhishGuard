import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePrefs } from "../app/PrefsContext.jsx";
import { useAuth } from "../auth/AuthProvider.jsx";
import MfaCard from "../components/MfaCard.jsx";
import { supabase } from "../lib/supabase.js";
import { usePageTitle } from "../lib/usePageTitle.js";
import { authedPost } from "../services/scanApi.js";

function Section({ title, description, children }) {
  return (
    <section className="card">
      <h2 className="text-[20px]">{title}</h2>
      {description ? <p className="mt-1 text-[14px] text-muted">{description}</p> : null}
      <div className="mt-5 grid gap-5">{children}</div>
    </section>
  );
}

function ProfileForm() {
  const { user, profile, refreshProfile } = useAuth();
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [state, setState] = useState({ busy: false, msg: "", err: "" });
  useEffect(() => {
    setName(profile?.full_name || "");
    setTitle(profile?.job_title || "");
  }, [profile]);

  async function save(e) {
    e.preventDefault();
    setState({ busy: true, msg: "", err: "" });
    const { error } = await supabase.from("profiles").update({ full_name: name.trim(), job_title: title.trim() || null }).eq("id", user.id);
    if (error) return setState({ busy: false, msg: "", err: "We couldn't save your changes. Please try again." });
    await refreshProfile();
    setState({ busy: false, msg: "Saved.", err: "" });
  }

  return (
    <form onSubmit={save} className="grid gap-5">
      <div><label htmlFor="s-name" className="label">Full name</label><input id="s-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></div>
      <div><label htmlFor="s-title" className="label">Job title <span className="font-normal text-muted">(optional)</span></label><input id="s-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></div>
      <div><label htmlFor="s-email" className="label">Email</label><input id="s-email" className="input" value={user?.email || ""} readOnly disabled /></div>
      <div className="flex items-center gap-4">
        <button type="submit" className="btn btn-primary btn-sm" disabled={state.busy}>{state.busy ? "Saving…" : "Save changes"}</button>
        {state.msg ? <span role="status" className="text-[14px] text-primary">{state.msg}</span> : null}
        {state.err ? <span role="alert" className="text-[14px] text-danger-ink">{state.err}</span> : null}
      </div>
    </form>
  );
}

function PasswordForm() {
  const [pw, setPw] = useState("");
  const [state, setState] = useState({ busy: false, msg: "", err: "" });
  async function save(e) {
    e.preventDefault();
    if (pw.length < 8) return setState({ busy: false, msg: "", err: "Use at least 8 characters." });
    if (pw.length > 72) return setState({ busy: false, msg: "", err: "Use 72 characters or fewer." });
    setState({ busy: true, msg: "", err: "" });
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) return setState({ busy: false, msg: "", err: error.message || "We couldn't change your password." });
    setPw("");
    setState({ busy: false, msg: "Password changed.", err: "" });
  }
  return (
    <form onSubmit={save} className="grid gap-4">
      <div><label htmlFor="s-pw" className="label">New password</label><input id="s-pw" type="password" className="input" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /><p className="hint mt-1.5">At least 8 characters.</p></div>
      <div className="flex items-center gap-4">
        <button type="submit" className="btn btn-outline btn-sm" disabled={state.busy}>{state.busy ? "Saving…" : "Change password"}</button>
        {state.msg ? <span role="status" className="text-[14px] text-primary">{state.msg}</span> : null}
        {state.err ? <span role="alert" className="text-[14px] text-danger-ink">{state.err}</span> : null}
      </div>
    </form>
  );
}

function DeleteAccount() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState({ busy: false, err: "" });

  async function remove(e) {
    e.preventDefault();
    setState({ busy: true, err: "" });
    try {
      await authedPost("/api/account-delete", { confirm: "DELETE" });
      await signOut();
      navigate("/", { replace: true });
    } catch (err) {
      setState({ busy: false, err: err.message || "We couldn't delete your account." });
    }
  }

  if (!open) return <div><button type="button" className="btn btn-danger btn-sm" onClick={() => setOpen(true)}>Delete my account</button></div>;
  return (
    <form onSubmit={remove} className="grid max-w-md gap-3 rounded-[14px] border border-danger/40 p-4">
      <p className="text-[15px]">This permanently deletes your account, profile and saved checks. It can't be undone. Type <strong>DELETE</strong> to confirm.</p>
      <input className="input" value={text} onChange={(e) => setText(e.target.value)} aria-label="Type DELETE to confirm" autoComplete="off" />
      {state.err ? <p role="alert" className="text-[14px] text-danger-ink">{state.err}</p> : null}
      <div className="flex gap-3">
        <button type="submit" className="btn btn-danger btn-sm" disabled={text !== "DELETE" || state.busy}>{state.busy ? "Deleting…" : "Delete forever"}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setOpen(false); setText(""); }}>Cancel</button>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  usePageTitle("Settings");
  const { privateMode, setPrivateMode } = usePrefs();
  const { platformRole } = useAuth();
  return (
    <div className="page grid gap-6">
      <div>
        <h1 className="text-[34px] sm:text-[40px]">Settings</h1>
        <p className="mt-2 text-[17px] text-muted">Your profile, privacy and security.</p>
      </div>

      <Section title="Profile"><ProfileForm /></Section>

      <Section title="Privacy" description="You decide what PhishGuard keeps.">
        <div className="flex items-start justify-between gap-6">
          <div>
            <p id="pm-label" className="text-[16px] font-semibold text-ink">Private mode</p>
            <p className="mt-1 max-w-md text-[14px] text-muted">Don't save a text preview with new checks. We still record the result and score so your monthly allowance is counted. The full text you paste is never stored either way.</p>
          </div>
          <button type="button" role="switch" aria-checked={privateMode} aria-labelledby="pm-label" className="switch shrink-0" onClick={() => setPrivateMode(!privateMode)} />
        </div>
        <p className="text-[14px] text-muted">You can delete individual checks, or your whole history, on the <Link to="/app/history" className="link">History</Link> page.</p>
      </Section>

      <Section title="Security">
        <PasswordForm />
        <div className="border-t border-soft pt-5"><MfaCard /></div>
        {platformRole ? <p className="text-[14px] text-muted">You are signed in as a platform administrator ({platformRole}). <Link to="/app/admin/benchmark" className="link">Open the accuracy benchmark</Link></p> : null}
      </Section>

      <Section title="Delete account" description="Erase your account and personal data."><DeleteAccount /></Section>
    </div>
  );
}

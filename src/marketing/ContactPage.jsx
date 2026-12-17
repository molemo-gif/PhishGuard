import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.jsx";
import { usePageTitle } from "../lib/usePageTitle.js";
import Icon from "./Icon.jsx";

const TOPICS = [
  ["general", "General question"],
  ["support", "Help with my account"],
  ["billing", "Billing"],
  ["business", "Business access"],
  ["education", "Schools & education"],
];

export default function ContactPage() {
  usePageTitle("Contact");
  const [params] = useSearchParams();
  const { profile } = useAuth();
  const initialTopic = TOPICS.some(([id]) => id === params.get("topic")) ? params.get("topic") : "general";
  const [form, setForm] = useState({ name: "", email: "", topic: initialTopic, message: "", website: "" });
  const [state, setState] = useState({ status: "idle", error: "" });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const name = form.name || profile?.full_name || "";
  const email = form.email || profile?.email || "";

  async function submit(e) {
    e.preventDefault();
    if (state.status === "sending") return;
    setState({ status: "sending", error: "" });
    try {
      const { supabase } = await import("../lib/supabase.js");
      const { data } = await supabase.auth.getSession();
      const headers = { "Content-Type": "application/json" };
      if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
      const res = await fetch("/api/contact", { method: "POST", headers, body: JSON.stringify({ ...form, name, email }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.ok === false) throw new Error(body.error || "We couldn't send your message. Please try again.");
      setState({ status: "sent", error: "" });
    } catch (err) {
      setState({ status: "idle", error: err.message });
    }
  }

  return (
    <div className="page-offset">
      <section className="section contact-section">
        <div className="container contact-grid">
          <div className="section-heading">
            <span className="eyebrow">CONTACT</span>
            <h2>Talk to the PhishGuard team.</h2>
            <p>Questions about the product, a school or business plan, or your account? Send us a message and we'll reply by email.</p>
            <ul className="contact-points">
              <li><Icon name="check" size={16} /> Schools and businesses: tell us your team size</li>
              <li><Icon name="check" size={16} /> Please don't paste passwords or full suspicious emails here</li>
            </ul>
          </div>

          {state.status === "sent" ? (
            <div className="contact-card form-success" role="status">
              <span className="mission-mark"><Icon name="check" size={30} /></span>
              <h3>Message sent</h3>
              <p>Thanks, we've got it. We'll reply to {email} as soon as we can.</p>
            </div>
          ) : (
            <form className="contact-card" onSubmit={submit} noValidate>
              <div className="form-field">
                <label htmlFor="c-name">Your name</label>
                <input id="c-name" className="form-input" value={name} onChange={set("name")} autoComplete="name" maxLength={120} required />
              </div>
              <div className="form-field">
                <label htmlFor="c-email">Email</label>
                <input id="c-email" type="email" className="form-input" value={email} onChange={set("email")} autoComplete="email" maxLength={254} required />
              </div>
              <div className="form-field">
                <label htmlFor="c-topic">Topic</label>
                <select id="c-topic" className="form-input" value={form.topic} onChange={set("topic")}>
                  {TOPICS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="c-message">Message</label>
                <textarea id="c-message" className="form-input" rows={6} value={form.message} onChange={set("message")} maxLength={4000} required />
              </div>
              {/* Honeypot: hidden from people; bots fill it in. */}
              <div className="hp" aria-hidden="true">
                <label>Website<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} /></label>
              </div>
              {state.error ? <p className="form-error" role="alert">{state.error}</p> : null}
              <button className="button" type="submit" disabled={state.status === "sending"}>
                {state.status === "sending" ? "Sending…" : "Send message"}
                <Icon name="arrow" size={16} />
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}

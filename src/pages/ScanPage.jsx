import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon.jsx";
import ScanResult from "../components/ScanResult.jsx";
import { usePrefs } from "../app/PrefsContext.jsx";
import { formatResetDate, usageState, useUsage } from "../app/UsageContext.jsx";
import { usePageTitle } from "../lib/usePageTitle.js";
import { parseScanError, scanEmail, scanLink, scanMessage } from "../services/scanApi.js";

const MODES = [
  { id: "message", label: "Message", icon: "message" },
  { id: "link", label: "Link", icon: "link" },
  { id: "email", label: "Email", icon: "mail" },
];

const EXAMPLES = {
  message: [
    {
      label: "Delivery scam",
      value:
        "USPS: Your package could not be delivered due to an unpaid postage fee of $1.99. Please update your delivery address immediately at https://usps-redeliver-parcel.top/tracking to prevent shipment return.",
    },
    {
      label: "Bank alert",
      value:
        "SECURITY ALERT: We detected an unauthorized transaction of $489.00 on your debit card. If this was not you, call our fraud department immediately or enter your OTP verification code to block the card.",
    },
    {
      label: "Normal chat",
      value: "Hey Alex! Just checking if we are still meeting at the library at 3pm today? Let me know when you're on your way.",
    },
  ],
  link: [
    { label: "Lookalike domain", value: "https://paypa1-security.com.verify-billing.xyz/login" },
    { label: "Raw IP address", value: "http://185.220.101.5:8080/account/verify" },
    { label: "Real PayPal", value: "https://www.paypal.com/signin" },
  ],
  email: [
    {
      label: "Phishing email",
      value: {
        sender: "security@paypa1-security-notice.xyz",
        reply_to: "support-harvest@external-mailbox.ru",
        subject: "URGENT: Your account has been temporarily locked",
        body: "Dear Customer,\n\nWe detected unauthorized login attempts from an unknown IP address. Your account has been suspended immediately. You must verify your credentials and billing details within 24 hours to prevent permanent deactivation.\n\nClick the link below to verify:\nhttps://paypa1.com.security-notice.xyz/signin",
        urls: "",
      },
    },
    {
      label: "Real GitHub email",
      value: {
        sender: "notifications@github.com",
        reply_to: "support@github.com",
        subject: "A new public key was added to your account",
        body: "Hi team,\n\nThe following SSH key was added to your GitHub account. If you believe this was added in error, please review your account settings at https://github.com/settings/keys.\n\nThanks,\nThe GitHub Team",
        urls: "",
      },
    },
  ],
};

const EMPTY_EMAIL = { sender: "", reply_to: "", subject: "", body: "", urls: "" };

const COPY = {
  message: { cta: "Check message", hint: "Works for SMS, WhatsApp and chat messages." },
  link: { cta: "Check link", hint: "You can paste the link without opening it. That's the safest way." },
  email: { cta: "Check email", hint: "Paste the email text. The sender address makes the check much stronger." },
};

export default function ScanPage() {
  usePageTitle("Scanner");
  const [params, setParams] = useSearchParams();
  const requested = params.get("mode");
  const mode = MODES.some((m) => m.id === requested) ? requested : "message";

  const [message, setMessage] = useState("");
  const [channel, setChannel] = useState("message");
  const [link, setLink] = useState("");
  const [email, setEmail] = useState(EMPTY_EMAIL);
  const [showMore, setShowMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [errorCode, setErrorCode] = useState(null);
  const [result, setResult] = useState(null);
  const resultRef = useRef(null);
  const { privateMode } = usePrefs();
  const { usage, setUsage, refresh } = useUsage();
  const quota = usageState(usage);

  // Bring a fresh result into view (respecting reduced-motion via the CSS in index.css).
  useEffect(() => {
    if (result && resultRef.current) resultRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);

  function switchMode(next) {
    if (next === mode) return;
    setParams(next === "message" ? {} : { mode: next }, { replace: true });
    setResult(null);
    setError(null);
  }

  function loadExample(example) {
    setError(null);
    setResult(null);
    if (mode === "message") setMessage(example.value);
    if (mode === "link") setLink(example.value);
    if (mode === "email") {
      setEmail(example.value);
      setShowMore(Boolean(example.value.reply_to));
    }
  }

  function clearAll() {
    setMessage("");
    setLink("");
    setEmail(EMPTY_EMAIL);
    setError(null);
    setResult(null);
  }

  async function handleSubmit(e) {
    e?.preventDefault();
    if (loading) return;
    setError(null);
    setErrorCode(null);

    // "Private mode" (Settings) asks the server not to keep even a short preview of this scan.
    const opts = { save_preview: !privateMode };
    let call;
    if (mode === "message") {
      if (!message.trim()) return setError("Paste the message you want to check.");
      call = () => scanMessage({ message: message.trim(), channel }, opts);
    } else if (mode === "link") {
      if (!link.trim()) return setError("Paste the link you want to check.");
      call = () => scanLink({ url: link.trim() }, opts);
    } else {
      if (!email.body.trim()) return setError("Paste the email text you want to check.");
      call = () => scanEmail({ ...email, body: email.body.trim() }, opts);
    }

    setLoading(true);
    setResult(null);
    try {
      const data = await call();
      setResult(data);
      if (data.usage) setUsage(data.usage); // the server returns the updated allowance
    } catch (err) {
      setError(parseScanError(err));
      setErrorCode(err?.code || null);
      if (err?.code === "quota_exceeded") refresh();
    } finally {
      setLoading(false);
    }
  }

  const submitOnShortcut = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") handleSubmit(e);
  };

  const setEmailField = (field) => (e) => setEmail((prev) => ({ ...prev, [field]: e.target.value }));

  return (
    <div className="page">
      <section className="text-center">
        <h1 className="text-[40px] leading-[1.08] sm:text-[56px]">Check before you click.</h1>
        <p className="mx-auto mt-4 max-w-[34rem] text-[19px] leading-snug text-muted sm:text-[21px]">
          Paste a message, link or email. PhishGuard tells you if it looks like a scam, and shows you why.
        </p>
        {usage ? (
          <p className="mt-4 text-[14px] text-muted" aria-live="polite">
            {quota.limit == null
              ? "Unlimited scans on your plan."
              : quota.remaining === 0
                ? <>You've used all {quota.limit} scans this month. <Link to="/app/billing" className="link">See plans</Link></>
                : <><strong className="text-ink">{quota.remaining}</strong> of {quota.limit} scans left this month · resets {formatResetDate(usage)}</>}
          </p>
        ) : null}
        <div className="mt-8 flex justify-center">
          <div className="segmented" role="group" aria-label="What do you want to check?">
            {MODES.map((m) => (
              <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => switchMode(m.id)}>
                <Icon name={m.icon} size={17} />
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="card mt-8 space-y-5" noValidate>
        {mode === "message" ? (
          <div>
            <div className="mb-1 flex items-center justify-between gap-3">
              <label htmlFor="message" className="label !mb-0">Message</label>
              <label className="flex items-center gap-2 text-[13px] text-muted">
                Received by
                <select className="input !h-8 !w-auto !py-0 !text-[13px]" value={channel} onChange={(e) => setChannel(e.target.value)} disabled={loading}>
                  <option value="message">Any</option>
                  <option value="sms">SMS</option>
                  <option value="whatsapp">WhatsApp</option>
                </select>
              </label>
            </div>
            <textarea
              id="message"
              className="input"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={submitOnShortcut}
              disabled={loading}
              placeholder="Paste the message here…"
            />
          </div>
        ) : null}

        {mode === "link" ? (
          <div>
            <label htmlFor="link" className="label">Link</label>
            <input
              id="link"
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck="false"
              className="input"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              disabled={loading}
              placeholder="https://"
            />
          </div>
        ) : null}

        {mode === "email" ? (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="sender" className="label">From</label>
                <input id="sender" type="text" autoComplete="off" spellCheck="false" className="input" value={email.sender} onChange={setEmailField("sender")} disabled={loading} placeholder="name@example.com" />
              </div>
              <div>
                <label htmlFor="subject" className="label">Subject</label>
                <input id="subject" type="text" className="input" value={email.subject} onChange={setEmailField("subject")} disabled={loading} placeholder="Subject line" />
              </div>
            </div>
            <div>
              <label htmlFor="body" className="label">Email text</label>
              <textarea id="body" className="input" rows={7} value={email.body} onChange={setEmailField("body")} onKeyDown={submitOnShortcut} disabled={loading} placeholder="Paste the email text here…" />
            </div>
            <div>
              <button type="button" className="btn btn-ghost btn-sm -ml-3.5" onClick={() => setShowMore((v) => !v)} aria-expanded={showMore}>
                <Icon name="chevron" size={16} className={showMore ? "rotate-180 transition-transform" : "transition-transform"} />
                Reply-to and extra links
              </button>
              {showMore ? (
                <div className="mt-3 grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reply_to" className="label">Reply-to</label>
                    <input id="reply_to" type="text" autoComplete="off" spellCheck="false" className="input" value={email.reply_to} onChange={setEmailField("reply_to")} disabled={loading} placeholder="Where replies go" />
                  </div>
                  <div>
                    <label htmlFor="urls" className="label">Extra links</label>
                    <input id="urls" type="text" autoComplete="off" spellCheck="false" className="input" value={email.urls} onChange={setEmailField("urls")} disabled={loading} placeholder="Separate with spaces" />
                  </div>
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? (<><span className="pg-spinner" />Checking…</>) : COPY[mode].cta}
          </button>
          <button type="button" className="btn btn-ghost" onClick={clearAll} disabled={loading}>Clear</button>
          <p className="hint ml-auto hidden sm:block">{COPY[mode].hint}</p>
        </div>

        {error ? (
          <div role="alert" className="flex items-start gap-3 rounded-[14px] border border-danger/40 bg-white px-4 py-3 text-[15px] text-danger-ink">
            <Icon name="alert" size={18} className="mt-0.5" />
            <span>
              {error}
              {errorCode === "quota_exceeded" ? <> <Link to="/app/billing" className="link">View plans</Link></> : null}
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 border-t border-soft pt-5">
          <span className="text-[13px] text-muted">Try an example</span>
          {EXAMPLES[mode].map((ex) => (
            <button key={ex.label} type="button" className="chip" onClick={() => loadExample(ex)} disabled={loading}>
              {ex.label}
            </button>
          ))}
        </div>
      </form>

      <div ref={resultRef} className="mt-8 scroll-mt-20" aria-live="polite">
        <ScanResult result={result} loading={loading} />
      </div>
    </div>
  );
}

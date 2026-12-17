import test from "node:test";
import assert from "node:assert/strict";
import { runAnalyzeLink, runAnalyzeMessage, runAnalyzeEmail, runAnalyze } from "../analyzer.js";
import { runBenchmark } from "../benchmarkRunner.js";

const level = (r) => r.riskLevel;

test("links: obvious phishing is HIGH", () => {
  for (const url of [
    "https://paypa1-security.com.verify-billing.xyz/login",
    "http://paypa1-secure-login.xyz/verify?acct=1",
    "http://185.220.101.5:8080/account/verify",
    "https://paypal.com.security-notice.xyz/signin",
    "https://rnicrosoft-support.top/login",
    "https://secure-login@evil-site.xyz/",
  ]) {
    const r = runAnalyzeLink(url);
    assert.equal(level(r), "HIGH", `${url} -> ${r.riskLevel} (${r.score})`);
  }
});

test("links: legitimate sites are SAFE", () => {
  for (const url of [
    "https://www.paypal.com/signin",
    "https://www.google.com",
    "https://accounts.google.com/signin",
    "https://github.com/settings/keys",
    "https://www.amazon.co.uk/orders",
    "https://apply.com/careers",
    "https://www.bbc.co.uk/news",
    "https://www.fnb.co.za/",
    "https://www.sars.gov.za/",
    "example.com",
  ]) {
    const r = runAnalyzeLink(url);
    assert.equal(level(r), "SAFE", `${url} -> ${r.riskLevel} (${r.score}) ${r.signals}`);
  }
});

test("links: shorteners over http are not marked safe", () => {
  assert.notEqual(level(runAnalyzeLink("http://bit.ly/abc123")), "SAFE");
});

test("links: bad input returns a friendly error, not a verdict", () => {
  assert.equal(runAnalyzeLink("hello").ok, false);
  assert.equal(runAnalyzeLink("ftp://example.com/file").ok, false);
  assert.equal(runAnalyzeLink("").ok, false);
});

test("messages: scams are HIGH", () => {
  const scams = [
    "USPS: Your package could not be delivered due to an unpaid postage fee of $1.99. Please update your delivery address immediately at https://usps-redeliver-parcel.top/tracking to prevent shipment return.",
    "SECURITY ALERT: We detected an unauthorized transaction of $489.00 on your debit card. If this was not you, call our fraud department immediately or enter your OTP verification code to block the card.",
    "Your parcel is held. Pay R25 customs fee now at http://bit.ly/abc or it is returned. Reply with OTP.",
    "Congratulations you won a free gift card! Claim reward now: http://win-prize.click/claim",
    "Your account is suspended. Install AnyDesk so our remote support can verify your account immediately.",
  ];
  for (const m of scams) {
    const r = runAnalyzeMessage(m);
    assert.equal(level(r), "HIGH", `${m.slice(0, 40)}… -> ${r.riskLevel} (${r.score})`);
  }
});

test("messages: normal chat is SAFE (no substring false positives)", () => {
  const ok = [
    "Hey Alex! Just checking if we are still meeting at the library at 3pm today?",
    "We're shopping for groceries and setting up the new router, spinning class later.",
    "Check out this repo https://github.com/vercel/next.js",
    "Reminder: your appointment is tomorrow at 10:00. Reply YES to confirm.",
    "I installed the npm package and it works.",
  ];
  for (const m of ok) {
    const r = runAnalyzeMessage(m);
    assert.equal(level(r), "SAFE", `"${m}" -> ${r.riskLevel} (${r.score}) ${r.signals}`);
  }
});

test("email: phishing sample is HIGH and score never exceeds 100", () => {
  const r = runAnalyzeEmail({
    sender: "security@paypa1-security-notice.xyz",
    reply_to: "support-harvest@external-mailbox.ru",
    subject: "URGENT: Your account has been temporarily locked",
    body: "Dear Customer,\n\nYour account has been suspended immediately. You must verify your credentials and password within 24 hours.\n\nhttps://paypa1.com.security-notice.xyz/signin",
    urls: "https://paypa1.com.security-notice.xyz/signin",
  });
  assert.equal(level(r), "HIGH");
  assert.ok(r.score <= 100 && r.score >= 0);
  assert.equal(r.technical.sender_domain, "paypa1-security-notice.xyz");
});

test("email: legitimate sample is SAFE", () => {
  const r = runAnalyzeEmail({
    sender: "notifications@github.com",
    reply_to: "support@github.com",
    subject: "A new public key was added to your account",
    body: "Hi team,\n\nThe following SSH key was added to your GitHub account. If you believe this was added in error, please review your account settings at https://github.com/settings/keys.\n\nThanks,\nThe GitHub Team",
    urls: "https://github.com/settings/keys",
  });
  assert.equal(level(r), "SAFE", `${r.score} ${r.signals}`);
});

test("email: reply-to mismatch and spoofed sender raise risk", () => {
  const r = runAnalyzeEmail({
    sender: "billing@paypa1.com",
    reply_to: "x@gmail.com",
    subject: "Invoice",
    body: "Please see the attached invoice.",
  });
  assert.notEqual(level(r), "SAFE");
  assert.ok(r.signals.some((s) => s.includes("Reply-To")));
});

test("email: empty body is rejected", () => {
  assert.equal(runAnalyzeEmail({ body: "   " }).ok, false);
});

test("scores stay within 0-100 for extreme input", () => {
  const r = runAnalyzeMessage("urgent immediately password otp unauthorized transaction anydesk gift card http://185.1.1.1:99/login@x.xyz bit.ly ".repeat(20));
  assert.ok(r.score <= 100);
});

test("runAnalyze routes by type", () => {
  assert.equal(runAnalyze("https://www.paypal.com/signin", "url").scan_type, "link");
  assert.equal(runAnalyze("hello there", "sms").scan_type, "message");
  assert.equal(runAnalyze("From: a@paypa1.com\nSubject: hi\n\nverify password now", "email").scan_type, "email");
});

test("benchmark: safe rows are predicted safe (casing bug regression)", () => {
  const out = runBenchmark([
    { type: "url", content: "https://www.google.com", expected: "safe" },
    { type: "sms", content: "see you at 3pm", expected: "safe" },
    { type: "url", content: "http://paypa1-secure-login.xyz/verify", expected: "scam" },
  ]);
  const predicted = out.results.map((r) => r.predicted);
  assert.deepEqual(predicted, ["safe", "safe", "scam"]);
});

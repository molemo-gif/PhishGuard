/**
 * PhishGuard detection engine (Node.js, rule-based).
 *
 * Deterministic and explainable: every point of risk comes with a human-readable
 * reason. It does NOT do live lookups (domain age, reputation feeds, page content).
 */

/* ------------------------------------------------------------------ */
/* Reference data                                                      */
/* ------------------------------------------------------------------ */

// `name` is the brand word attackers imitate; `domains` are the official registrable domains.
const BRANDS = [
  { name: "paypal", domains: ["paypal.com", "paypal.me", "paypalobjects.com"] },
  { name: "google", domains: ["google.com", "gmail.com", "youtube.com", "goo.gl", "google.co.za", "googleusercontent.com", "googleapis.com", "gstatic.com"] },
  { name: "microsoft", domains: ["microsoft.com", "live.com", "outlook.com", "office.com", "office365.com", "microsoftonline.com", "msn.com"] },
  { name: "apple", domains: ["apple.com", "icloud.com"] },
  { name: "amazon", domains: ["amazon.com", "amazon.co.uk", "amazon.de", "amazon.co.za", "amazonaws.com"] },
  { name: "netflix", domains: ["netflix.com"] },
  { name: "facebook", domains: ["facebook.com", "fb.com", "meta.com", "facebookmail.com"] },
  { name: "instagram", domains: ["instagram.com"] },
  { name: "whatsapp", domains: ["whatsapp.com", "whatsapp.net"] },
  { name: "linkedin", domains: ["linkedin.com"] },
  { name: "dropbox", domains: ["dropbox.com"] },
  { name: "docusign", domains: ["docusign.com", "docusign.net"] },
  { name: "chase", domains: ["chase.com"] },
  { name: "bankofamerica", domains: ["bankofamerica.com", "bofa.com"] },
  { name: "wellsfargo", domains: ["wellsfargo.com"] },
  { name: "usps", domains: ["usps.com"] },
  { name: "fedex", domains: ["fedex.com"] },
  { name: "dhl", domains: ["dhl.com", "dhl.de"] },
  { name: "ups", domains: ["ups.com"] },
  { name: "fnb", domains: ["fnb.co.za"] },
  { name: "absa", domains: ["absa.co.za", "absa.africa"] },
  { name: "standardbank", domains: ["standardbank.co.za", "standardbank.com"] },
  { name: "nedbank", domains: ["nedbank.co.za"] },
  { name: "capitec", domains: ["capitecbank.co.za"] },
  { name: "sars", domains: ["sars.gov.za"] },
  { name: "takealot", domains: ["takealot.com"] },
];

const BRAND_LABELS = {
  paypal: "PayPal", google: "Google", microsoft: "Microsoft", apple: "Apple", amazon: "Amazon",
  netflix: "Netflix", facebook: "Facebook", instagram: "Instagram", whatsapp: "WhatsApp",
  linkedin: "LinkedIn", dropbox: "Dropbox", docusign: "DocuSign", chase: "Chase",
  bankofamerica: "Bank of America", wellsfargo: "Wells Fargo", usps: "USPS", fedex: "FedEx",
  dhl: "DHL", ups: "UPS", fnb: "FNB", absa: "Absa", standardbank: "Standard Bank",
  nedbank: "Nedbank", capitec: "Capitec", sars: "SARS", takealot: "Takealot",
};
const brandLabel = (name) => BRAND_LABELS[name] || name;

const OTHER_TRUSTED = ["github.com", "wikipedia.org", "twitter.com", "x.com", "yahoo.com", "zoom.us", "slack.com"];

const TRUSTED_DOMAINS = new Set([...BRANDS.flatMap((b) => b.domains), ...OTHER_TRUSTED]);

const DANGEROUS_TLDS = new Set([
  "xyz", "tk", "ml", "ga", "cf", "gq", "ru", "su", "top", "click", "buzz", "loan", "icu", "work", "rest", "fit", "zip", "mov",
]);

const KNOWN_SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "is.gd", "ow.ly", "buff.ly", "goo.gl", "tiny.cc", "rb.gy", "cutt.ly", "shorturl.at",
]);

// Public suffixes with two parts, so "bbc.co.uk" has registrable domain "bbc.co.uk".
const TWO_PART_SUFFIXES = new Set([
  "co.uk", "gov.uk", "org.uk", "ac.uk", "com.au", "net.au", "org.au", "co.nz", "co.jp",
  "co.za", "org.za", "gov.za", "ac.za", "net.za", "web.za", "co.in", "com.br", "com.mx", "co.ke", "com.ng",
]);

const URL_KEYWORDS = new Set([
  "login", "signin", "verify", "verification", "account", "update", "bank", "password",
  "wallet", "recover", "secure", "billing", "confirm", "unlock", "suspended",
]);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const compile = (terms) =>
  terms.map((t) => ({ t, re: new RegExp(`(?<![a-z0-9])${escapeRe(t)}(?![a-z0-9])`, "i") }));

const URGENCY = compile([
  "urgent", "immediately", "within 24 hours", "suspended", "account locked", "action required", "final notice",
  "terminated", "deactivated", "deadline", "before interruption", "act now", "last warning", "expires today",
]);
const CREDENTIALS = compile([
  "password", "otp", "pin", "verification code", "login to verify", "one-time passcode", "one-time pin", "social security",
  "enter credentials", "confirm your identity", "enter your code", "cvv", "card number", "verify your account",
]);
const FINANCIAL = compile([
  "wire transfer", "bitcoin", "cryptocurrency", "gift card", "overdue invoice", "refund pending", "unpaid postage",
  "payment declined", "direct deposit", "tax refund", "sars refund", "eligible for a refund",
]);
const DELIVERY_CARRIERS = compile(["usps", "fedex", "dhl", "ups", "royal mail", "evri", "postnet", "pargo"]);
const DELIVERY = compile([
  "parcel", "package", "delivery attempted", "undelivered package", "redelivery fee", "customs fee", "customs",
  "unpaid postage", "unpaid fee", "delivery fee", "update delivery address", "tracking link", "shipment delayed",
  "reschedule delivery", "held at customs", "could not be delivered",
]);
const BANKING = compile([
  "unauthorized transaction", "unauthorised transaction", "fraud alert", "suspicious transaction", "card suspended",
  "account blocked", "debit card locked", "call our fraud department", "bank security alert",
  "wire transfer requested", "chase alert", "bofa alert", "wells fargo alert", "card has been blocked",
]);
const PRIZES = compile([
  "congratulations you won", "you have won", "selected for a prize", "claim your gift card", "free gift card",
  "lottery winner", "exclusive reward", "claim reward now", "claim your prize",
]);
const REMOTE_ACCESS = compile([
  "anydesk", "teamviewer", "quicksupport", "install our app", "download apk", "remote access", "remote support",
]);
const GENERIC_LURES = compile(["click here", "click the link", "dear customer", "dear user", "dear account holder"]);

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function hits(lower, compiled) {
  return compiled.filter(({ re }) => re.test(lower)).map(({ t }) => t);
}

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const truncate = (s, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function levenshtein(a, b) {
  if (a === b) return 0;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length][b.length];
}

export function extractUrlsFromText(text) {
  if (!text || typeof text !== "string") return [];
  const re = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
  const seen = new Set();
  const out = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    const u = m[0].replace(/[.,;:!?)'"]+$/, "");
    if (!seen.has(u)) {
      seen.add(u);
      out.push(u);
    }
  }
  return out;
}

/** Pull URLs out of a free-form field (newline / comma / space separated, scheme optional). */
function extractUrlsFromField(field) {
  if (!field || typeof field !== "string") return [];
  const out = new Set(extractUrlsFromText(field));
  for (const tok of field.split(/[\s,]+/)) {
    if (/^https?:\/\//i.test(tok)) continue;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(tok)) out.add(`https://${tok}`);
  }
  return [...out];
}

export function getApexDomain(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join(".");
  if (TWO_PART_SUFFIXES.has(lastTwo)) return parts.slice(-3).join(".");
  return lastTwo;
}

export function isIpAddress(hostname) {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || /^\[[0-9a-f:]+\]$/i.test(hostname);
}

/* ------------------------------------------------------------------ */
/* Brand / lookalike detection                                         */
/* ------------------------------------------------------------------ */

function leetVariants(token) {
  const maps = [
    { 0: "o", 1: "l", 3: "e", 4: "a", 5: "s", 7: "t" },
    { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" },
  ];
  const out = new Set();
  for (const map of maps) {
    const v = token.replace(/[013457]/g, (c) => map[c]).replace(/rn/g, "m").replace(/vv/g, "w");
    if (v !== token) out.add(v);
  }
  return [...out];
}

/**
 * Inspect a hostname against known brands.
 * Returns { kind: "official" | "impersonation" | "lookalike" | "regional", brand, token } or null.
 */
export function checkBrand(hostname) {
  const apex = getApexDomain(hostname);
  const official = BRANDS.find((b) => b.domains.includes(apex));
  if (official) return { kind: "official", brand: official.name };

  const apexLabel = apex.split(".")[0];
  const tld = apex.split(".").pop();
  const tokens = hostname.split(/[.\-_]/).filter(Boolean);
  let best = null;
  const rank = { lookalike: 3, impersonation: 2, regional: 1 };
  const consider = (kind, brand, token) => {
    if (!best || rank[kind] > rank[best.kind]) best = { kind, brand, token };
  };

  for (const { name } of BRANDS) {
    for (const token of tokens) {
      if (token === name) {
        // e.g. amazon.fr is probably a regional site, but paypal.com.evil.xyz is not.
        if (apexLabel === name && !DANGEROUS_TLDS.has(tld)) consider("regional", name, token);
        else consider("impersonation", name, token);
        continue;
      }
      if (name.length >= 6 && token.length <= name.length + 12 && (token.startsWith(name) || token.endsWith(name))) {
        consider("impersonation", name, token);
        continue;
      }
      const variants = leetVariants(token);
      if (name.length >= 4 && variants.includes(name)) {
        consider("lookalike", name, token);
        continue;
      }
      if (name.length >= 6 && token.length >= 5) {
        const close = [token, ...variants].some((v) => levenshtein(v, name) === 1);
        if (close) consider("lookalike", name, token);
      }
    }
  }
  return best;
}

/** Risk signals that depend only on a hostname (used for URLs and email sender domains). */
function inspectHost(hostname, label = "") {
  const prefix = label ? `${label} ` : "";
  const signals = [];
  const positive = [];
  let score = 0;

  const apex = getApexDomain(hostname);
  const tld = hostname.split(".").pop() || "";
  const labels = hostname.split(".");

  if (isIpAddress(hostname)) {
    score += 35;
    signals.push(`${prefix}Host is a raw IP address (${hostname}) rather than a registered domain.`);
    return { score, signals, positive, apex, brand: null };
  }

  if (labels.some((l) => l.startsWith("xn--"))) {
    score += 30;
    signals.push(`${prefix}Domain uses Punycode ('xn--'), a common trick for look-alike characters.`);
  }

  if (KNOWN_SHORTENERS.has(hostname)) {
    score += 20;
    signals.push(`${prefix}Uses the URL shortener ${hostname}, which hides the real destination.`);
  }

  if (DANGEROUS_TLDS.has(tld)) {
    score += 25;
    signals.push(`${prefix}The ".${tld}" ending is frequently abused for phishing.`);
  }

  if ((hostname.match(/-/g) || []).length >= 3) {
    score += 15;
    signals.push(`${prefix}Domain contains many hyphens, typical of throwaway phishing domains.`);
  }

  const apexParts = apex.split(".").length;
  if (labels.length - apexParts >= 3) {
    score += 10;
    signals.push(`${prefix}Address has an unusually deep chain of subdomains.`);
  }

  const brand = checkBrand(hostname);
  if (brand?.kind === "official") {
    positive.push(`${prefix}Domain belongs to the official ${brandLabel(brand.brand)} site.`);
  } else if (brand?.kind === "lookalike") {
    score += 50;
    signals.unshift(`${prefix}'${brand.token}' imitates ${brandLabel(brand.brand)} using look-alike characters; the real domain is '${apex}'.`);
  } else if (brand?.kind === "impersonation") {
    score += 45;
    signals.unshift(`${prefix}Uses the ${brandLabel(brand.brand)} name, but the actual domain is '${apex}', which is not an official ${brandLabel(brand.brand)} domain.`);
  } else if (brand?.kind === "regional") {
    score += 10;
    signals.push(`${prefix}Uses the ${brandLabel(brand.brand)} name on '${apex}', which isn't a domain we recognise as official.`);
  }

  return { score, signals, positive, apex, brand };
}

/* ------------------------------------------------------------------ */
/* URL analysis                                                        */
/* ------------------------------------------------------------------ */

export function resolveInputToUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return { url: null, extracted: [], error: "Nothing to analyze." };

  const extracted = extractUrlsFromText(trimmed);
  if (/^https?:\/\//i.test(trimmed)) {
    const first = trimmed.split(/\s/)[0];
    return { url: first, extracted: extracted.length ? extracted : [first] };
  }
  if (extracted.length > 0) return { url: extracted[0], extracted };
  if (/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/|\?|#|$)/i.test(trimmed)) {
    const candidate = `https://${trimmed.split(/\s/)[0]}`;
    try {
      new URL(candidate);
      return { url: candidate, extracted: [candidate] };
    } catch {
      /* fall through */
    }
  }
  return { url: null, extracted, error: "That doesn't look like a web address. Try something like https://example.com" };
}

export function analyzeUrlString(urlString) {
  const raw = String(urlString || "").trim();
  let parsed;
  try {
    parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: "Invalid URL format." };
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { ok: false, error: "Only http and https links can be analysed." };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname.includes(".") && !isIpAddress(hostname)) {
    return { ok: false, error: "That doesn't look like a web address. Try something like https://example.com" };
  }

  const usesHttps = parsed.protocol === "https:";
  const host = inspectHost(hostname);
  let score = host.score;
  const signals = [...host.signals];
  const positiveIndicators = [...host.positive];

  if (usesHttps) {
    positiveIndicators.push("Uses an encrypted HTTPS connection.");
  } else {
    score += 10;
    signals.push("Uses unencrypted HTTP, so anything typed here can be intercepted.");
  }

  if (parsed.username || parsed.password) {
    score += 45;
    signals.push("Contains a username section before an '@', a trick used to disguise the real destination.");
  }

  if (parsed.port && !["80", "443"].includes(parsed.port)) {
    score += 10;
    signals.push(`Uses a non-standard port (${parsed.port}).`);
  }

  if (host.brand?.kind !== "official" && !TRUSTED_DOMAINS.has(host.apex)) {
    const words = new Set(`${hostname} ${parsed.pathname} ${parsed.search}`.toLowerCase().split(/[^a-z0-9]+/));
    const found = [...URL_KEYWORDS].filter((k) => words.has(k));
    if (found.length > 0) {
      score += 15;
      signals.push(`Contains credential/login keywords: ${found.slice(0, 3).join(", ")}.`);
    }
  }

  return {
    ok: true,
    url: raw,
    hostname,
    apexDomain: host.apex,
    usesHttps,
    score: clamp(score),
    signals,
    positiveIndicators,
  };
}

/** Analyse up to 5 links and summarise the riskiest one. */
function analyzeEmbeddedUrls(urls) {
  const analysed = urls
    .slice(0, 5)
    .map((u) => analyzeUrlString(u))
    .filter((r) => r.ok);
  if (analysed.length === 0) return { maxScore: 0, signals: [], positive: [], analysed };
  const worst = analysed.reduce((a, b) => (b.score > a.score ? b : a));
  const signals = [];
  if (worst.score >= 30) {
    signals.push(`Contains a risky link: ${truncate(worst.url)}`);
    signals.push(...worst.signals.slice(0, 3));
  }
  const positive = [];
  if (worst.score < 30) {
    positive.push(`${analysed.length === 1 ? "The link looks" : "The links look"} unremarkable: no risk indicators found.`);
  }
  return { maxScore: worst.score, signals, positive, analysed };
}

/* ------------------------------------------------------------------ */
/* Text analysis (messages + email bodies)                             */
/* ------------------------------------------------------------------ */

export function analyzeTextString(textString, { extraUrls = [] } = {}) {
  const input = String(textString || "").trim();
  const lower = input.toLowerCase();
  const urls = [...new Set([...extractUrlsFromText(input), ...extraUrls])];

  let score = 0;
  let tactics = 0;
  const signals = [];
  const positiveIndicators = [];

  const add = (found, points, message) => {
    if (found.length === 0) return;
    score += points;
    tactics += 1;
    signals.push(`${message}: ${found.slice(0, 2).join(", ")}.`);
  };

  const carrier = hits(lower, DELIVERY_CARRIERS);
  const delivery = hits(lower, DELIVERY);
  if (delivery.length > 0) add(delivery, 25, "Parcel / delivery scam pattern");
  else if (carrier.length > 0) score += 5;

  add(hits(lower, BANKING), 30, "Banking fraud / account security lure");
  add(hits(lower, CREDENTIALS), 30, "Asks for credentials or a verification code");
  add(hits(lower, URGENCY), 15, "High-pressure urgency language");
  add(hits(lower, FINANCIAL), 20, "Financial payment or refund bait");
  add(hits(lower, PRIZES), 30, "Prize / reward scam lure");
  add(hits(lower, REMOTE_ACCESS), 35, "Pushes you to install remote-access software");
  add(hits(lower, GENERIC_LURES), 10, "Generic greeting or click-bait phrasing");

  const embedded = analyzeEmbeddedUrls(urls);
  if (embedded.maxScore >= 65) score += 45;
  else if (embedded.maxScore >= 30) score += 25;
  else if (embedded.maxScore >= 10) score += 5;
  // A clearly malicious link is the most important finding, so list it first.
  if (embedded.maxScore >= 65) signals.unshift(...embedded.signals);
  else signals.push(...embedded.signals);
  positiveIndicators.push(...embedded.positive);

  if (tactics >= 2) {
    score += 10;
    signals.push("Combines several scam tactics, which is typical of phishing campaigns.");
  }
  if (urls.length === 0) positiveIndicators.push("No links found in the text.");
  if (tactics === 0) positiveIndicators.push("No typical social-engineering phrases (fake delivery, banking alerts, prizes) found.");

  return { ok: true, urls, score: clamp(score), signals, positiveIndicators };
}

/* ------------------------------------------------------------------ */
/* Unified response                                                    */
/* ------------------------------------------------------------------ */

export const THRESHOLDS = { high: 65, suspicious: 30 };

function scoreToVerdict(score) {
  if (score >= THRESHOLDS.high) return { verdict: "HIGH RISK", riskLevel: "HIGH" };
  if (score >= THRESHOLDS.suspicious) return { verdict: "SUSPICIOUS", riskLevel: "MEDIUM" };
  return { verdict: "LIKELY SAFE", riskLevel: "SAFE" };
}

const TIPS = {
  "HIGH RISK": [
    "Do not click any links or enter passwords or codes.",
    "Verify the sender through an official channel you already trust, not one given in the message.",
    "Report it to your provider or IT/security team, then delete it.",
  ],
  SUSPICIOUS: [
    "Check the full domain and sender spelling carefully before acting.",
    "Open the official website or app yourself instead of following the link.",
    "Never share verification codes or passwords.",
  ],
  "LIKELY SAFE": [
    "No red flags found, but always check the address bar before entering credentials.",
    "Stay cautious of unexpected requests, even from known senders.",
  ],
};

function buildUnifiedResponse(scanType, raw, technical = {}) {
  const score = clamp(raw.score || 0);
  const { verdict, riskLevel } = scoreToVerdict(score);
  const signals = raw.signals || [];
  const positive = raw.positiveIndicators || [];

  const explanation =
    verdict === "HIGH RISK"
      ? `Strongest warning sign: ${signals[0] || "strong social-engineering patterns."}`
      : verdict === "SUSPICIOUS"
        ? `Worth a second look. ${signals[0] || "Proceed with caution."}`
        : "No significant phishing patterns were found.";

  const safetyTips = TIPS[verdict];

  return {
    ok: true,
    scan_type: scanType,
    verdict,
    riskLevel,
    risk_level: riskLevel,
    score,
    risk_score: score,
    explanation,
    reasons: signals.length ? signals : [explanation],
    signals,
    indicators: signals.slice(0, 6),
    positive_indicators: positive,
    unavailable_checks: [
      "Analysed locally with PhishGuard's built-in rules. Live checks such as domain age, reputation feeds and page content were not performed.",
    ],
    safetyTips,
    safety_tips: safetyTips,
    recommendation: safetyTips[0],
    technical: { ...technical, engine: "local-rules" },
    timestamp: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/* Public entry points                                                 */
/* ------------------------------------------------------------------ */

function parseAddress(value) {
  const m = String(value || "").match(/([^\s<>()"',;]+)@([a-z0-9.-]+\.[a-z]{2,})/i);
  return m ? { address: `${m[1]}@${m[2]}`.toLowerCase(), domain: m[2].toLowerCase() } : null;
}

export function runAnalyzeEmail({ sender, reply_to, recipient, subject, body, urls }) {
  if (!body?.trim()) return { ok: false, error: "Email body is required." };

  const text = [subject, body].filter(Boolean).join("\n");
  const res = analyzeTextString(text, { extraUrls: extractUrlsFromField(urls) });
  let score = res.score;
  const signals = [...res.signals];
  const positive = [...res.positiveIndicators];

  const from = parseAddress(sender);
  if (sender?.trim() && !from) {
    score += 10;
    signals.unshift("The sender doesn't look like a valid email address.");
  }
  if (from) {
    const host = inspectHost(from.domain, "Sender domain:");
    if (host.score > 0) {
      score += Math.min(host.score, 60);
      signals.unshift(...host.signals);
    }
    positive.push(...host.positive);
  }

  const reply = parseAddress(reply_to);
  if (from && reply) {
    const a = getApexDomain(from.domain);
    const b = getApexDomain(reply.domain);
    if (a !== b) {
      score += 30;
      signals.push(`Reply-To goes to '${b}' but the email claims to be from '${a}'.`);
    } else {
      positive.push("Reply-To matches the sender's domain.");
    }
  }

  return buildUnifiedResponse(
    "email",
    { score, signals, positiveIndicators: positive },
    {
      sender: sender?.trim() || null,
      reply_to: reply_to?.trim() || null,
      recipient: recipient?.trim() || null,
      subject: subject?.trim() || null,
      sender_domain: from?.domain || null,
      extracted_urls: res.urls,
    },
  );
}

export function runAnalyzeMessage(message) {
  const trimmed = String(message || "").trim();
  if (!trimmed) return { ok: false, error: "Message text is required." };
  const res = analyzeTextString(trimmed);
  return buildUnifiedResponse("message", res, { urls_found: res.urls });
}

export function runAnalyzeLink(url) {
  const resolved = resolveInputToUrl(url);
  if (!resolved.url) return { ok: false, error: resolved.error || "Enter a valid URL to analyze." };
  const res = analyzeUrlString(resolved.url);
  if (!res.ok) return { ok: false, error: res.error };
  return buildUnifiedResponse("link", res, {
    url: resolved.url,
    hostname: res.hostname,
    uses_https: res.usesHttps,
  });
}

/** Very small parser so pasted raw emails ("From: ... Subject: ...") work in the benchmark. */
function parseRawEmail(raw) {
  const header = (name) => raw.match(new RegExp(`^${name}:\\s*(.+)$`, "im"))?.[1]?.trim();
  return {
    sender: header("From"),
    reply_to: header("Reply-To"),
    subject: header("Subject"),
    body: raw,
  };
}

/**
 * Generic entry point (benchmark + legacy endpoint).
 * `type` is optional: "url" | "email" | "sms"/"message".
 */
export function runAnalyze(input, type = "") {
  const trimmed = String(input || "").trim();
  if (type === "email") return runAnalyzeEmail(parseRawEmail(trimmed));
  const isPureUrl = !/\s/.test(trimmed) && (/^https?:\/\//i.test(trimmed) || /^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed));
  if (type === "url" || isPureUrl) return runAnalyzeLink(trimmed);
  return runAnalyzeMessage(trimmed);
}

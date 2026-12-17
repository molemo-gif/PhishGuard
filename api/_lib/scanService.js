// Pure scan logic (no network): validation, running the engine, and shaping what is saved.
import { runAnalyzeEmail, runAnalyzeLink, runAnalyzeMessage } from "../../engine/analyzer.js";
import { str, UUID_RE } from "./http.js";

export const LIMITS = { email: 20000, message: 5000, url: 2048 };
export const ENGINE_VERSION = "rules-1";
const CHANNELS = new Set(["sms", "whatsapp"]);
const CLASSIFICATION = { HIGH: "phishing", MEDIUM: "suspicious", SAFE: "safe" };

/** Validates the request body. Returns { error } or the cleaned request. */
export function parseScanRequest(body) {
  const type = body?.scan_type;
  const organisationId = body?.organisation_id ?? null;
  if (organisationId !== null && !(typeof organisationId === "string" && UUID_RE.test(organisationId))) {
    return { error: "Invalid organisation." };
  }
  const savePreview = body?.save_preview !== false;

  if (type === "link") {
    const url = str(body?.url);
    if (!url) return { error: "URL is required." };
    if (url.length > LIMITS.url) return { error: `URL is too long (max ${LIMITS.url.toLocaleString()} characters).` };
    return { type, dbType: "url", payload: { url }, organisationId, savePreview };
  }
  if (type === "message") {
    const message = str(body?.message);
    if (!message) return { error: "Message text is required." };
    if (message.length > LIMITS.message) return { error: `Message is too long (max ${LIMITS.message.toLocaleString()} characters).` };
    const channel = str(body?.channel).toLowerCase();
    return { type, dbType: CHANNELS.has(channel) ? channel : "message", payload: { message }, organisationId, savePreview };
  }
  if (type === "email") {
    const emailBody = str(body?.body);
    if (!emailBody) return { error: "Email body is required." };
    if (emailBody.length > LIMITS.email) return { error: `Email is too long (max ${LIMITS.email.toLocaleString()} characters).` };
    return {
      type,
      dbType: "email",
      payload: {
        sender: str(body?.sender) || undefined,
        reply_to: str(body?.reply_to) || undefined,
        recipient: str(body?.recipient) || undefined,
        subject: str(body?.subject) || undefined,
        body: emailBody,
        urls: str(body?.urls) || undefined,
      },
      organisationId,
      savePreview,
    };
  }
  return { error: "Unknown scan type." };
}

export function analyse(req) {
  if (req.type === "link") return runAnalyzeLink(req.payload.url);
  if (req.type === "message") return runAnalyzeMessage(req.payload.message);
  return runAnalyzeEmail(req.payload);
}

const maskNumbers = (s) => s.replace(/\d{6,}/g, (m) => "•".repeat(m.length));

/** A short label for History. Query strings and long digit runs (codes, account numbers) are never kept. */
export function buildPreview(req) {
  let raw;
  if (req.type === "link") {
    try {
      const u = new URL(/^https?:\/\//i.test(req.payload.url) ? req.payload.url : `https://${req.payload.url}`);
      raw = `${u.host}${u.pathname === "/" ? "" : u.pathname}`.slice(0, 120);
    } catch {
      raw = req.payload.url.split(/[?#]/)[0].slice(0, 120);
    }
  } else if (req.type === "email") {
    raw = (req.payload.subject || req.payload.sender || "Pasted email").slice(0, 80);
  } else {
    raw = req.payload.message.slice(0, 80);
  }
  return maskNumbers(raw.replace(/\s+/g, " ").trim());
}

function stripUrl(u) {
  try {
    const parsed = new URL(u);
    return `${parsed.origin}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return String(u).split(/[?#]/)[0];
  }
}

const domainOf = (addr) => (typeof addr === "string" && addr.includes("@") ? addr.split("@").pop().replace(/[>\s].*$/, "").toLowerCase() : null);

const URL_IN_TEXT = /https?:\/\/[^\s"'<>)\]]+/gi;
/** Replaces every URL found inside a piece of text with its query-free form. */
const scrubText = (v) => (typeof v === "string" ? v.replace(URL_IN_TEXT, (m) => stripUrl(m)) : v);
const scrubDeep = (v) =>
  Array.isArray(v) ? v.map(scrubDeep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubDeep(x)])) : scrubText(v);

/**
 * What is saved in the database: the result with personal details removed.
 * Addresses become domains, URLs lose their query strings everywhere (including inside the plain-English
 * reasons), and subject/recipient are dropped. (The live result shown on screen right after a scan
 * still has the full detail; only the saved copy is reduced.)
 */
export function sanitiseForStorage(result) {
  const t = result.technical || {};
  const technical = { engine: t.engine || "local-rules" };
  if (t.url) technical.url = stripUrl(t.url);
  if (t.hostname) technical.hostname = t.hostname;
  if (typeof t.uses_https === "boolean") technical.uses_https = t.uses_https;
  if (t.sender_domain) technical.sender_domain = t.sender_domain;
  if (t.reply_to) technical.reply_to_domain = domainOf(t.reply_to);
  const links = t.extracted_urls?.length ? t.extracted_urls : t.urls_found;
  if (links?.length) technical.extracted_urls = links.slice(0, 20).map(stripUrl);
  return scrubDeep({ ...result, technical });
}

export function toCompleteScanArgs(scanId, result) {
  const stored = sanitiseForStorage(result);
  return {
    p_scan_id: scanId,
    p_risk_score: Math.round(result.score ?? 0),
    p_threat_classification: CLASSIFICATION[result.riskLevel] || "unknown",
    p_analysis_summary: stored.explanation || null,
    p_detected_indicators: stored.indicators || [],
    p_recommendations: stored.safetyTips || [],
    p_detailed_analysis: { result: stored },
    p_explanation: stored.explanation || null,
    p_recommended_actions: stored.safetyTips || [],
    p_analysis_engine: stored.technical.engine,
    p_engine_version: ENGINE_VERSION,
  };
}

export const targetDomain = (result) => result.technical?.hostname || result.technical?.sender_domain || null;

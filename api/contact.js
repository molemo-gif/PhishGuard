// POST /api/contact: stores a contact-form message (server-side only; the table has no public access).
import { getDeps as defaultGetDeps } from "./_lib/deps.js";
import { authenticate, json, methodNotAllowed, str } from "./_lib/http.js";
import { captureError, withRequestLogging } from "./_lib/logger.js";

const TOPICS = new Set(["general", "business", "education", "billing", "support"]);
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function makeContactHandler(getDeps = defaultGetDeps) {
  return async function handler(req, res) {
    if (req.method !== "POST") return methodNotAllowed(res);
    const body = req.body || {};

    // Honeypot: real people never fill the hidden "website" field. Pretend success so bots move on.
    if (str(body.website)) return json(res, 200, { ok: true });

    const name = str(body.name);
    const email = str(body.email).toLowerCase();
    const message = str(body.message);
    const topic = TOPICS.has(str(body.topic)) ? str(body.topic) : "general";
    if (!name || name.length > 120) return json(res, 400, { ok: false, error: "Please enter your name." });
    if (!EMAIL_RE.test(email) || email.length > 254) return json(res, 400, { ok: false, error: "Please enter a valid email address." });
    if (message.length < 5) return json(res, 400, { ok: false, error: "Please write a short message." });
    if (message.length > 4000) return json(res, 400, { ok: false, error: "Message is too long (max 4,000 characters)." });

    let deps;
    try {
      deps = getDeps();
    } catch (err) {
      captureError(err, { event: "contact.config_error" });
      return json(res, 500, { ok: false, error: "The server isn't configured yet." });
    }

    const session = await authenticate(req, deps); // optional: links the message to the account if signed in
    const { error } = await deps.admin
      .from("contact_messages")
      .insert({ name, email, topic, message, user_id: session?.user?.id ?? null });
    if (error) {
      captureError(error, { event: "contact.insert_failed" });
      return json(res, 500, { ok: false, error: "We couldn't send your message. Please try again." });
    }
    return json(res, 200, { ok: true });
  };
}

export default withRequestLogging(makeContactHandler(), "/api/contact");

// Translates between database scan rows and the shapes the UI components expect.

export const DB_TO_VERDICT = {
  phishing: "HIGH RISK",
  malicious: "HIGH RISK",
  suspicious: "SUSPICIOUS",
  spam: "SUSPICIOUS",
  safe: "LIKELY SAFE",
  unknown: "UNKNOWN",
};

export const TYPE_LABEL = {
  url: { label: "Link", icon: "link" },
  email: { label: "Email", icon: "mail" },
  message: { label: "Message", icon: "message" },
  sms: { label: "SMS", icon: "message" },
  whatsapp: { label: "WhatsApp", icon: "message" },
};

/** Rebuilds a full result for <ScanResult> from a saved scan (and its saved report, when available). */
export function resultFromSaved(scan, report) {
  const saved = report?.detailed_analysis?.result;
  if (saved) return saved;
  const verdict = DB_TO_VERDICT[scan.threat_classification] || "UNKNOWN";
  return {
    ok: true,
    verdict,
    score: scan.risk_score ?? 0,
    explanation: scan.analysis_summary || "",
    signals: Array.isArray(scan.detected_indicators) ? scan.detected_indicators : [],
    safetyTips: Array.isArray(scan.recommendations) ? scan.recommendations : [],
    positive_indicators: [],
    unavailable_checks: [],
    technical: {},
    timestamp: scan.completed_at || scan.created_at,
  };
}

export const RECENT_COLUMNS = "id,scan_type,status,risk_score,threat_classification,content_preview,target_domain,created_at";

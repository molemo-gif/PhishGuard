import Papa from "papaparse";

const REQUIRED = ["type", "content", "expected"];

function normalizeFieldName(name) {
  return String(name || "")
    .trim()
    .toLowerCase();
}

/**
 * @param {File} file
 * @returns {Promise<{ rows: Array<{type:string,content:string,expected:string}>, rowCount: number }>}
 */
export function parseBenchmarkCsv(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => normalizeFieldName(h),
      complete: (parsed) => {
        const fields = (parsed.meta.fields || []).map(normalizeFieldName);
        const missing = REQUIRED.filter((c) => !fields.includes(c));
        if (missing.length) {
          reject(
            new Error(
              `CSV is missing required column(s): ${missing.join(", ")}. Expected columns: type, content, expected.`,
            ),
          );
          return;
        }

        const rows = [];
        for (const row of parsed.data) {
          if (!row || typeof row !== "object") continue;
          const type = row.type != null ? String(row.type).trim() : "";
          const content = row.content != null ? String(row.content) : "";
          const expected = row.expected != null ? String(row.expected).trim() : "";
          if (!type && !content && !expected) continue;
          rows.push({ type, content, expected });
        }

        if (rows.length === 0) {
          reject(new Error("No data rows found in CSV."));
          return;
        }

        resolve({ rows, rowCount: rows.length });
      },
      error: (err) => reject(err || new Error("Failed to parse CSV.")),
    });
  });
}

export function exportResultsCsv(results, meta = {}) {
  const header = [
    "type",
    "content",
    "expected",
    "predicted",
    "risk_level",
    "correct",
    "skipped",
    "error",
    "started_at",
    "finished_at",
  ];
  const lines = [header.join(",")];

  const esc = (v) => {
    const s = v == null ? "" : String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  for (const r of results) {
    lines.push(
      [
        esc(r.type),
        esc(r.content),
        esc(r.expected),
        esc(r.predicted),
        esc(r.riskLevel),
        esc(r.correct),
        esc(r.skipped),
        esc(r.error),
        esc(meta.startedAt),
        esc(meta.finishedAt),
      ].join(","),
    );
  }

  return lines.join("\n");
}

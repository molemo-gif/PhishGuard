import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider.jsx";
import Icon from "../components/Icon.jsx";
import ScanResult from "../components/ScanResult.jsx";
import ScanRow from "../components/ScanRow.jsx";
import { supabase } from "../lib/supabase.js";
import { usePageTitle } from "../lib/usePageTitle.js";
import { RECENT_COLUMNS, resultFromSaved } from "../utils/scanMapping.js";

const PAGE = 20;
const TYPES = [["all", "All types"], ["url", "Links"], ["email", "Emails"], ["message", "Messages"]];
const RISKS = [["all", "Any result"], ["phishing", "High risk"], ["suspicious", "Suspicious"], ["safe", "Looks safe"]];

export default function HistoryPage() {
  usePageTitle("History");
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [type, setType] = useState("all");
  const [risk, setRisk] = useState("all");
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(
    async (offset) => {
      setLoading(true);
      setError("");
      let q = supabase
        .from("scans")
        .select(RECENT_COLUMNS)
        .eq("user_id", user.id)
        .is("organisation_id", null)
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        .range(offset, offset + PAGE - 1);
      if (type !== "all") q = q.in("scan_type", type === "message" ? ["message", "sms", "whatsapp"] : [type]);
      if (risk !== "all") q = q.in("threat_classification", risk === "phishing" ? ["phishing", "malicious"] : [risk]);
      const { data, error: err } = await q;
      setLoading(false);
      if (err) return setError("We couldn't load your history. Please try again.");
      setRows((prev) => (offset === 0 ? data : [...prev, ...data]));
      setHasMore(data.length === PAGE);
    },
    [user.id, type, risk],
  );

  useEffect(() => {
    setSelected(null);
    setDetail(null);
    load(0);
  }, [load]);

  async function open(scan) {
    setSelected(scan);
    setDetail(null);
    setDetailLoading(true);
    const { data } = await supabase.from("scan_reports").select("detailed_analysis").eq("scan_id", scan.id).maybeSingle();
    setDetail(resultFromSaved(scan, data));
    setDetailLoading(false);
  }

  async function remove(scan) {
    const { error: err } = await supabase.from("scans").delete().eq("id", scan.id);
    if (err) return setError("We couldn't delete that scan. Please try again.");
    setRows((r) => r.filter((x) => x.id !== scan.id));
    setSelected(null);
    setDetail(null);
  }

  async function clearAll() {
    const { error: err } = await supabase.from("scans").delete().eq("user_id", user.id).is("organisation_id", null);
    setConfirm(false);
    if (err) return setError("We couldn't clear your history. Please try again.");
    setRows([]);
    setSelected(null);
    setDetail(null);
    setHasMore(false);
  }

  const filtered = type !== "all" || risk !== "all";

  return (
    <div className="page-wide">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[34px] sm:text-[40px]">History</h1>
          <p className="mt-2 text-[17px] text-muted">Your past checks. Only you can see them.</p>
        </div>
        {rows.length > 0 && !confirm ? (
          <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirm(true)}>Clear history</button>
        ) : null}
      </div>

      {confirm ? (
        <div role="alertdialog" aria-label="Confirm clearing history" className="mt-5 flex flex-wrap items-center gap-3 rounded-[14px] border border-danger/40 bg-white px-4 py-3">
          <p className="flex-1 text-[15px]">Delete all your saved checks? This can't be undone, and it doesn't give back scans from your monthly allowance.</p>
          <button type="button" className="btn btn-danger btn-sm" onClick={clearAll}>Delete everything</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-3">
        <label className="sr-only" htmlFor="f-type">Type</label>
        <select id="f-type" className="input !w-auto" value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <label className="sr-only" htmlFor="f-risk">Result</label>
        <select id="f-risk" className="input !w-auto" value={risk} onChange={(e) => setRisk(e.target.value)}>{RISKS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      </div>

      {error ? <p role="alert" className="mt-5 text-[15px] text-danger-ink">{error}</p> : null}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="card !p-3" aria-label="Past checks">
          {loading && rows.length === 0 ? (
            <div className="grid gap-3 p-3" aria-hidden="true">{[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-[14px] bg-soft" />)}</div>
          ) : rows.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <Icon name="clock" size={28} className="mx-auto text-muted" />
              <p className="mt-3 text-[17px] text-ink">{filtered ? "Nothing matches those filters." : "No checks yet."}</p>
              {!filtered ? <Link to="/app/scanner" className="btn btn-primary btn-sm mt-5">Run a scan</Link> : null}
            </div>
          ) : (
            <>
              {rows.map((scan) => <ScanRow key={scan.id} scan={scan} selected={selected?.id === scan.id} onSelect={open} />)}
              {hasMore ? (
                <div className="p-3 text-center">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => load(rows.length)} disabled={loading}>{loading ? "Loading…" : "Load more"}</button>
                </div>
              ) : null}
            </>
          )}
        </section>

        <section aria-live="polite" aria-label="Scan details">
          {selected ? (
            <>
              <ScanResult result={detail} loading={detailLoading} />
              {!detailLoading ? (
                <div className="mt-4 flex justify-end">
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(selected)}>Delete this check</button>
                </div>
              ) : null}
            </>
          ) : rows.length > 0 ? (
            <div className="card hidden text-center text-muted lg:block">Select a check to see its full result.</div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase.js";

const UsageContext = createContext(null);

/** The monthly allowance, shared by the sidebar, dashboard, scanner and billing pages. */
export function UsageProvider({ children }) {
  const [usage, setUsage] = useState(null);
  const refresh = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_usage_summary", { p_organisation_id: null });
    if (!error && data) setUsage(data);
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  const value = useMemo(() => ({ usage, setUsage, refresh }), [usage, refresh]);
  return <UsageContext.Provider value={value}>{children}</UsageContext.Provider>;
}

export function useUsage() {
  const ctx = useContext(UsageContext);
  if (!ctx) throw new Error("useUsage must be used within UsageProvider");
  return ctx;
}

export function usageState(usage) {
  if (!usage) return { limit: null, used: 0, remaining: null, pct: 0, tone: "" };
  const limit = usage.scan_limit;
  const used = usage.scans_used ?? 0;
  const remaining = usage.scans_remaining;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const tone = limit != null && remaining === 0 ? "full" : limit != null && remaining <= 1 ? "warn" : "";
  return { limit, used, remaining, pct, tone };
}

export const formatResetDate = (usage) =>
  usage?.period_end
    ? new Date(`${usage.period_end}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })
    : "";

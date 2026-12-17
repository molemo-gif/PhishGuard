import { useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "../lib/supabase.js";

/** Live status for the footer: reads the public maintenance flag and open incidents. Hidden if unavailable. */
export function useSystemStatus() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    if (!supabaseConfigured) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const [m, i] = await Promise.all([
          supabase.from("maintenance_status").select("is_active").maybeSingle(),
          supabase.from("system_incidents").select("id").neq("status", "resolved").limit(1),
        ]);
        if (cancelled || m.error || i.error) return;
        if (m.data?.is_active) setStatus({ ok: false, label: "Maintenance in progress" });
        else if (i.data?.length) setStatus({ ok: false, label: "Service issue under investigation" });
        else setStatus({ ok: true, label: "Systems operational" });
      } catch {
        /* status is a nicety; stay hidden on failure */
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return status;
}

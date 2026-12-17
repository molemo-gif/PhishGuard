import { createContext, useContext, useEffect, useMemo, useState } from "react";

const KEY = "phishguard:privateMode";
const PrefsContext = createContext(null);

function read() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Private mode: do not save a text preview with new scans (the result and score are still recorded). */
export function PrefsProvider({ children }) {
  const [privateMode, setPrivateMode] = useState(read);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, privateMode ? "1" : "0");
    } catch {
      /* storage unavailable: the setting just won't persist */
    }
  }, [privateMode]);
  const value = useMemo(() => ({ privateMode, setPrivateMode }), [privateMode]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used within PrefsProvider");
  return ctx;
}

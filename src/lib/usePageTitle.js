import { useEffect } from "react";

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · PhishGuard` : "PhishGuard · Stay one step ahead of phishing";
  }, [title]);
}

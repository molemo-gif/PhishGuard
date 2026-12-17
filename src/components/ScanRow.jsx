import Icon from "./Icon.jsx";
import RiskBadge from "./RiskBadge.jsx";
import { DB_TO_VERDICT, TYPE_LABEL } from "../utils/scanMapping.js";

export const formatWhen = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** One saved scan as a list row. Renders as a button when onSelect is provided. */
export default function ScanRow({ scan, selected = false, onSelect }) {
  const t = TYPE_LABEL[scan.scan_type] || { label: "Scan", icon: "shield-check" };
  const label = scan.content_preview || scan.target_domain || "No preview saved";
  const body = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint text-primary">
        <Icon name={t.icon} size={18} />
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-[16px] text-ink">{label}</span>
        <span className="block text-[13px] text-muted">{t.label} · {formatWhen(scan.created_at)}</span>
      </span>
      <RiskBadge verdict={DB_TO_VERDICT[scan.threat_classification] || "UNKNOWN"} />
    </>
  );
  const cls = `flex w-full items-center gap-4 rounded-[14px] px-3 py-3 ${selected ? "bg-mint" : "hover:bg-parchment"}`;
  return onSelect ? (
    <button type="button" className={cls} onClick={() => onSelect(scan)} aria-pressed={selected}>{body}</button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

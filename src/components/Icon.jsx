const ICONS = {
  shield: [["path", "M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"]],
  "shield-check": [["path", "M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"], ["path", "M9 12l2 2 4-4"]],
  link: [["path", "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"], ["path", "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"]],
  message: [["path", "M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.6A8 8 0 1 1 21 12z"]],
  mail: [["path", "M4 6h16v12H4z"], ["path", "M4 7l8 6 8-6"]],
  check: [["path", "M5 12.5l4.5 4.5L19 7.5"]],
  alert: [["path", "M12 4l9 16H3L12 4z"], ["path", "M12 10v4"], ["path", "M12 17.2v.01"]],
  info: [["circle", 12, 12, 9], ["path", "M12 11v5"], ["path", "M12 8v.01"]],
  clock: [["circle", 12, 12, 9], ["path", "M12 7v5l3 2"]],
  chevron: [["path", "M6 9l6 6 6-6"]],
  copy: [["path", "M9 9h10v11H9z"], ["path", "M5 15V4h10"]],
  trash: [["path", "M5 7h14"], ["path", "M10 11v6"], ["path", "M14 11v6"], ["path", "M7 7l1 13h8l1-13"], ["path", "M9 7V4h6v3"]],
  dashboard: [["path", "M4 4h7v7H4z"], ["path", "M13 4h7v4h-7z"], ["path", "M13 11h7v9h-7z"], ["path", "M4 14h7v6H4z"]],
  scan: [["path", "M4 8V5a1 1 0 0 1 1-1h3"], ["path", "M16 4h3a1 1 0 0 1 1 1v3"], ["path", "M20 16v3a1 1 0 0 1-1 1h-3"], ["path", "M8 20H5a1 1 0 0 1-1-1v-3"], ["path", "M8 12h8"]],
  card: [["path", "M3 6h18v12H3z"], ["path", "M3 10h18"], ["path", "M7 15h3"]],
  settings: [["circle", 12, 12, 3], ["path", "M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"]],
  logout: [["path", "M10 4H5v16h5"], ["path", "M15 8l4 4-4 4"], ["path", "M9 12h10"]],
  menu: [["path", "M4 7h16"], ["path", "M4 12h16"], ["path", "M4 17h16"]],
  close: [["path", "M6 6l12 12"], ["path", "M18 6L6 18"]],
  lock: [["path", "M6 11h12v9H6z"], ["path", "M8.5 11V8a3.5 3.5 0 0 1 7 0v3"]],
  user: [["circle", 12, 8, 4], ["path", "M4 20c1-4 4-6 8-6s7 2 8 6"]],
  arrow: [["path", "M5 12h14"], ["path", "M13 6l6 6-6 6"]],
  chart: [["path", "M5 20V10"], ["path", "M12 20V4"], ["path", "M19 20v-7"]],
};

export default function Icon({ name, size = 20, className = "", strokeWidth = 1.8 }) {
  const parts = ICONS[name] || [];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {parts.map((p, i) =>
        p[0] === "circle" ? <circle key={i} cx={p[1]} cy={p[2]} r={p[3]} /> : <path key={i} d={p[1]} />,
      )}
    </svg>
  );
}

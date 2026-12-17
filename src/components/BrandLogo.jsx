import Icon from "./Icon.jsx";

export default function BrandLogo({ light = false, size = 36 }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="flex items-center justify-center rounded-[10px] bg-brand text-white" style={{ width: size, height: size }}>
        <Icon name="shield-check" size={Math.round(size * 0.62)} strokeWidth={2} />
      </span>
      <span className={`text-[19px] font-bold tracking-[-0.04em] ${light ? "text-white" : "text-ink"}`}>
        Phish<span className="text-brand">Guard</span>
      </span>
    </span>
  );
}

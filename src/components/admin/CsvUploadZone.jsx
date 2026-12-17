import { useCallback, useRef, useState } from "react";

export default function CsvUploadZone({ disabled, onFileSelected, fileName }) {
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);

  const onPick = useCallback(() => {
    if (!disabled) inputRef.current?.click();
  }, [disabled]);

  const handleChange = (e) => {
    const f = e.target.files?.[0];
    if (f) onFileSelected(f);
    e.target.value = "";
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    if (disabled) return;
    const f = e.dataTransfer.files?.[0];
    if (f && /\.csv$/i.test(f.name)) onFileSelected(f);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onPick();
      }}
      onClick={onPick}
      onDragEnter={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => setDrag(false)}
      onDrop={handleDrop}
      className={`cursor-pointer rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
        drag
          ? "border-emerald-400 bg-emerald-400/10"
          : "border-white/20 bg-zinc-900/40 hover:border-emerald-400/50"
      } ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={handleChange}
        disabled={disabled}
      />
      <p className="text-sm font-semibold text-white">Drop a CSV here or click to upload</p>
      <p className="mt-2 text-xs text-zinc-400">Required columns: type, content, expected</p>
      {fileName ? (
        <p className="mt-4 truncate text-sm text-emerald-300" title={fileName}>
          Loaded: {fileName}
        </p>
      ) : (
        <p className="mt-4 text-xs text-zinc-500">No file selected</p>
      )}
    </div>
  );
}

// One-off helper (kept for reference): converts the Figma Make stylesheet into src/styles/marketing.css,
// scoping every rule under `.mk` so it can never leak into the app screens.
// Usage: node scripts/scope-figma-css.mjs <path-to-figma-index.css>
import fs from "node:fs";
import postcss from "postcss";

const input = process.argv[2];
const css = fs.readFileSync(input, "utf8");
const root = postcss.parse(css);
const KEYFRAMES = ["spin", "breathe", "load", "fadeUp"];

root.walkAtRules("import", (r) => r.remove());      // fonts are self-hosted; tailwind is imported by the app
root.walkAtRules("layer", (r) => r.remove());        // html/body/button base rules are replaced below

root.walkRules((rule) => {
  if (rule.parent?.type === "atrule" && /keyframes$/.test(rule.parent.name)) return;
  rule.selectors = rule.selectors.map((s) => {
    s = s.trim();
    if (s === ":root") return ".mk";
    return `.mk ${s}`;
  });
});

let out = root.toString();
for (const k of KEYFRAMES) {
  out = out.replace(new RegExp(`@keyframes ${k}\\b`, "g"), `@keyframes mk-${k}`);
  out = out.replace(new RegExp(`(animation[^;{}]*?)\\b${k}\\b`, "g"), `$1mk-${k}`);
}

const base = `/* PhishGuard marketing site: generated from the Figma Make stylesheet (scoped under .mk). */
@layer base {
  .mk { font-family: "Manrope Variable", "Manrope", system-ui, sans-serif; color: var(--ink); background: #fff;
        font-size: 16px; line-height: 1.5; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
  .mk a { color: inherit; text-decoration: none; }
  .mk button { cursor: pointer; font: inherit; }
  .mk :is(h1, h2, h3, h4) { font-weight: inherit; letter-spacing: normal; line-height: inherit; color: inherit; }
  .mk button, .mk a { -webkit-tap-highlight-color: transparent; }
}
`;
fs.writeFileSync(new URL("../src/styles/marketing.css", import.meta.url), base + out);
console.log("wrote src/styles/marketing.css", (base + out).length, "chars");

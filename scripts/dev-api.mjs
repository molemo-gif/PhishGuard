// Local development server: mounts every file in /api exactly like Vercel does, on http://127.0.0.1:3001.
// The web dev server (Vite) proxies /api here, so the browser sees one origin, as in production.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import express from "express";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const file of [".env.local", ".env"]) {
  const p = path.join(root, file);
  if (fs.existsSync(p)) process.loadEnvFile(p);
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

const apiDir = path.join(root, "api");
for (const file of fs.readdirSync(apiDir).filter((f) => f.endsWith(".js"))) {
  const name = file.replace(/\.js$/, "");
  const mod = await import(pathToFileURL(path.join(apiDir, file)).href);
  app.all(`/api/${name}`, (req, res, next) => Promise.resolve(mod.default(req, res)).catch(next));
  console.log(`  mounted /api/${name}`);
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") return res.status(400).json({ ok: false, error: "Request body is not valid JSON." });
  console.error(err);
  res.status(500).json({ ok: false, error: "Something went wrong on the server." });
});

const PORT = Number(process.env.API_PORT || 3001);
app.listen(PORT, "127.0.0.1", () => console.log(`PhishGuard API on http://127.0.0.1:${PORT}`));

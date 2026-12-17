// One command for development: starts the API (3001) and the web app (5173) together.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const services = [
  { name: "api", script: "dev:api" },
  { name: "web", script: "dev:web" },
];
let stopping = false;
const children = [];

function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try { child.kill(); } catch { /* already stopped */ }
  }
  setTimeout(() => process.exit(0), 300);
}

for (const { name, script } of services) {
  const child = spawn("npm", ["run", script], { cwd: root, shell: true, stdio: ["ignore", "pipe", "pipe"] });
  const tag = `[${name}] `;
  const forward = (stream, out) =>
    stream.on("data", (chunk) => String(chunk).split(/\r?\n/).filter(Boolean).forEach((line) => out.write(`${tag}${line}\n`)));
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);
  child.on("exit", (code) => {
    if (!stopping) console.log(`${tag}stopped (exit code ${code}). Shutting down.`);
    shutdown();
  });
  children.push(child);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
console.log("Starting PhishGuard (dev). Open http://localhost:5173 when both services are ready.");

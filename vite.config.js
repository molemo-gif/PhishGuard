import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// In development the browser talks to Vite (5173); /api is forwarded to the local API server (3001),
// so the app sees a single origin, exactly like production on Vercel.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { "/api": { target: "http://127.0.0.1:3001", changeOrigin: false } },
  },
  build: { sourcemap: false, chunkSizeWarningLimit: 700 },
});

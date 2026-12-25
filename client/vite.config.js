import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const api = process.env.API_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  plugins: [react()],
  build: { assetsDir: "static" },
  server: {
    // The Host header is kept, so the API's same-origin check accepts requests from the dev server.
    proxy: { "/api": { target: api, changeOrigin: false }, "/uploads": { target: api, changeOrigin: false } }
  }
});

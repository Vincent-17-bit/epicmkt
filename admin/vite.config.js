import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import headHints from "./vite.head.js";

export default defineConfig({
  plugins: [react(), headHints()],
  test: { environment: "jsdom", globals: true, css: false, include: ["src/**/*.ui.test.{js,jsx}"] },
  server: { port: 5175 },
  preview: { port: 4173 },
  build: {
    target: "esnext",
    rollupOptions: {
      // Libraries change rarely: in their own files they stay cached across our deployments.
      output: {
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(id)) return "react";
          if (/node_modules\/(@supabase|iceberg-js)\//.test(id)) return "supabase";
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": "/src",
    },
  },
});

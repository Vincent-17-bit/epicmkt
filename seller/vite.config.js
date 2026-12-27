import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { inlineCss, preloadFont, privateSourceMaps, supabaseAllowedByPolicy } from "./vite.plugins.js";

export default defineConfig({
  plugins: [react(), supabaseAllowedByPolicy(), inlineCss(), preloadFont(), privateSourceMaps()],
  // Maps for reading error reports. "hidden" leaves no pointer in the bundle, and privateSourceMaps moves them out of dist.
  build: { sourcemap: "hidden" },
  server: { port: 5174 },
  test: { environment: "jsdom", globals: true, setupFiles: "./src/test/setup.js", css: false, include: ["src/**/*.test.{js,jsx}"], exclude: ["src/api/api.test.js"] },
});

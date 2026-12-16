import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// The visit counter (GoatCounter) goes only into the web version: pages.yml sets
// NUZDIARY_GOATCOUNTER for its build. The desktop app and local dev never load it.
const goatCounter = process.env.NUZDIARY_GOATCOUNTER;
const visitCounter = {
  name: "nuzdiary-visit-counter",
  transformIndexHtml: () =>
    goatCounter
      ? [{ tag: "script", attrs: { "data-goatcounter": goatCounter, async: true, src: "https://gc.zgo.at/count.js" }, injectTo: "head" as const }]
      : [],
};

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), visitCounter],

  // Where the app is served from. The desktop app uses "/"; the web version on GitHub Pages lives
  // at duesette.github.io/NuzDiary/, so its build sets NUZDIARY_BASE=/NuzDiary/ (see pages.yml).
  base: process.env.NUZDIARY_BASE ?? "/",

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));

/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Unique id per build: baked into the app and written to version.json so open apps can detect updates.
const BUILD_ID = Date.now().toString(36);

const versionFile = (): Plugin => ({
  name: "version-file",
  apply: "build",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build: BUILD_ID }) });
  },
});

export default defineConfig({
  plugins: [react(), versionFile()],
  base: "./",
  // preview.html: the same app with a translucent status bar, to test on the Home Screen (issue #23)
  build: { rollupOptions: { input: { main: "index.html", preview: "preview.html" } } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
  define: { __BUILD_ID__: JSON.stringify(process.env.NODE_ENV === "production" ? BUILD_ID : "dev") },
});

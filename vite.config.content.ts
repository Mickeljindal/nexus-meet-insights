/**
 * Builds the Google Meet content script.
 *
 * Content scripts have no module loader, so this must be a single self-contained
 * IIFE with no import statements and no code-split chunks. It also must not
 * clear the output directory, since the panel/worker build already wrote there.
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = dirname(fileURLToPath(import.meta.url));
const extensionSrc = resolve(root, "extension/src");

export default defineConfig({
  root: extensionSrc,
  resolve: {
    alias: { "@": resolve(root, "src") },
  },
  build: {
    outDir: resolve(root, "dist-extension"),
    emptyOutDir: false,
    target: "chrome116",
    minify: false,
    sourcemap: true,
    lib: {
      entry: resolve(extensionSrc, "content/observer.ts"),
      formats: ["iife"],
      name: "KivoraMeetObserver",
      fileName: () => "content/observer.js",
    },
    rollupOptions: {
      output: {
        extend: true,
        inlineDynamicImports: true,
      },
    },
  },
});

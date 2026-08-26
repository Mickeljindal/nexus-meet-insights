/**
 * Builds the side panel and the MV3 service worker as ES modules.
 *
 * The content script is deliberately NOT built here: Chrome content scripts
 * cannot be ES modules, so they need a separate IIFE build
 * (see vite.config.content.ts).
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const root = dirname(fileURLToPath(import.meta.url));
const extensionSrc = resolve(root, "extension/src");
const outDir = resolve(root, "dist-extension");

function copyManifest(): Plugin {
  return {
    name: "kivora-copy-manifest",
    closeBundle() {
      mkdirSync(outDir, { recursive: true });
      copyFileSync(resolve(root, "extension/manifest.json"), resolve(outDir, "manifest.json"));
    },
  };
}

export default defineConfig({
  root: extensionSrc,
  plugins: [react(), tailwindcss(), copyManifest()],
  resolve: {
    alias: { "@": resolve(root, "src") },
    dedupe: ["react", "react-dom"],
  },
  build: {
    outDir,
    emptyOutDir: true,
    target: "chrome116",
    // Extensions run from disk; a readable bundle keeps review and debugging sane.
    minify: false,
    sourcemap: true,
    rollupOptions: {
      input: {
        "panel/index": resolve(extensionSrc, "panel/index.html"),
        "background/service-worker": resolve(extensionSrc, "background/service-worker.ts"),
      },
      output: {
        format: "es",
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});

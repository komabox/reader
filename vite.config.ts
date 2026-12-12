import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const src = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL("./package.json", import.meta.url)), "utf8"),
) as { version: string };

export default defineConfig({
  plugins: [react()],
  // The package version is injected at build time so `src/index.ts` can stay
  // in sync with package.json instead of hardcoding a second copy.
  define: {
    __KOMABOX_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    lib: {
      entry: {
        index: src("./src/index.ts"),
        "komabox/index": src("./src/komabox/index.ts"),
        styles: src("./src/styles.css"),
      },
      formats: ["es"],
      cssFileName: "styles",
    },
    rollupOptions: {
      external: ["react", "react-dom", "react/jsx-runtime", "react-dom/client"],
      output: {
        // The directive must remain the first bytes for Next.js consumers; the
        // SPDX banner follows it for license tooling.
        banner: `"use client";\n/*! @erid3/komabox-reader v${pkg.version} | MIT License | SPDX-License-Identifier: MIT */`,
        // Vite keeps whitespace in ES library output so `#__PURE__` annotations
        // survive for consumers' tree-shaking. The bundle budget prefers the
        // smaller output; annotation comments are still kept on purpose.
        minify: true,
        comments: { annotation: true, jsdoc: false, legal: true },
      },
    },
    sourcemap: true,
    target: "es2022",
    cssCodeSplit: true,
    cssMinify: true,
  },
});

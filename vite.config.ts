import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const src = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [react()],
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
    minify: true,
    rollupOptions: {
      external: ["react", "react-dom", "react/jsx-runtime", "react-dom/client"],
      output: {
        banner: '"use client";',
        // Vite keeps whitespace in ES library output so `#__PURE__` annotations
        // survive for consumers' tree-shaking. The bundle budget prefers the
        // smaller output; annotation comments are still kept on purpose.
        minify: true,
        comments: { annotation: true, jsdoc: false, legal: false },
      },
    },
    sourcemap: true,
    target: "es2022",
    cssCodeSplit: true,
    cssMinify: true,
  },
});

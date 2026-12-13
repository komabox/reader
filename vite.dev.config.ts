import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { readPackageVersion } from "./scripts/read-package-version.ts";

const version = readPackageVersion();

const resolveFromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// `pnpm dev` at the repo root serves the runnable example against `src/`, so
// edits to the demo and the library hot-reload together without a rebuild.
// The example's own `dev`, `build`, and tests keep resolving the workspace
// package (dist) so packaging and published types stay covered.
export default defineConfig({
  root: resolveFromRoot("./examples/basic"),
  plugins: [react()],
  define: {
    __KOMABOX_VERSION__: JSON.stringify(version),
  },
  resolve: {
    alias: [
      {
        find: /^@erid3\/komabox-reader\/styles\.css$/,
        replacement: resolveFromRoot("./src/styles.css"),
      },
      {
        find: /^@erid3\/komabox-reader\/komabox$/,
        replacement: resolveFromRoot("./src/komabox/index.ts"),
      },
      {
        find: /^@erid3\/komabox-reader$/,
        replacement: resolveFromRoot("./src/index.ts"),
      },
    ],
    dedupe: ["react", "react-dom"],
  },
});

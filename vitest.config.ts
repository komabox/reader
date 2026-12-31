import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { readPackageVersion } from "./scripts/read-package-version.ts";

const version = readPackageVersion();

export default defineConfig({
  plugins: [react()],
  // Mirror the build-time define so tests exercise the real package version.
  define: {
    __KOMABOX_VERSION__: JSON.stringify(version),
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "website/src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: ["src/test/**", "website/**"],
    },
  },
});

import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: { ...cloudflare.env, vitest: true },
  ignorePatterns: [...cloudflare.ignorePatterns, "dist/**", "coverage/**", "examples/*/dist/**"],
  overrides: [
    {
      files: ["scripts/**"],
      rules: {
        // Build and verification scripts report results on stdout.
        "no-console": "off",
      },
    },
    {
      files: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "**/__tests__/**/*.{ts,tsx}"],
      rules: {
        // Test doubles and DOM query narrowing deliberately assert concrete types.
        "typescript/no-unsafe-type-assertion": "off",
      },
    },
    {
      files: ["src/util/rotationLock.ts"],
      rules: {
        // `Screen.orientation` is not part of the TypeScript DOM lib.
        "typescript/no-unsafe-type-assertion": "off",
      },
    },
  ],
  rules: {
    // Temporary during the Cloudflare preset migration. Each rule is either
    // enabled with fixes or documented as off in a follow-up commit.
    // DOM and error narrowing relies on `instanceof`; duck typing these
    // built-ins would be less precise.
    "@nkzw/no-instanceof": "off",
    // The codebase uses braceless single-line guards for readability.
    curly: "off",
    // Test doubles deliberately cast through structural fakes; production
    // code builds typed records instead of chaining assertions.
    "quality/no-chained-type-assertions": "off",
    // Settings storage and nested schema reads return unknown by design;
    // callers normalize or validate before use.
    "quality/no-unknown-returns": "off",
    // Stored settings, API payloads, and test fakes are untyped dictionaries
    // until they cross a validation boundary.
    "quality/no-unsafe-dictionary-type": "off",
    // Latest-value refs are synced during render to keep gesture and
    // navigation handlers stable across renders.
    "react/refs": "off",
    // Async loading and chapter resets intentionally update state from effects;
    // these flows are covered by the reader integration tests.
    "react/set-state-in-effect": "off",
    // Public types and tests consistently use `T[]` / `readonly T[]`.
    "typescript/array-type": "off",
  },
});

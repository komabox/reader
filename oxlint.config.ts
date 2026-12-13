import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

export default defineConfig({
  extends: [cloudflare],
  env: { ...cloudflare.env, vitest: true },
  ignorePatterns: [...cloudflare.ignorePatterns, "dist/**", "coverage/**", "examples/*/dist/**"],
  rules: {
    // Temporary during the Cloudflare preset migration. Each rule is either
    // enabled with fixes or documented as off in a follow-up commit.
    "@nkzw/no-instanceof": "off",
    curly: "off",
    "import/consistent-type-specifier-style": "off",
    "import/no-namespace": "off",
    "no-console": "off",
    "no-promise-executor-return": "off",
    "quality/no-chained-type-assertions": "off",
    "quality/no-conditional-empty-object-spread": "off",
    "quality/no-unknown-returns": "off",
    "quality/no-unsafe-dictionary-type": "off",
    "react/exhaustive-deps": "off",
    "react/refs": "off",
    "react/set-state-in-effect": "off",
    "typescript/array-type": "off",
    "typescript/no-unnecessary-type-assertion": "off",
    "typescript/no-unsafe-type-assertion": "off",
    "typescript/unbound-method": "off",
    "unicorn/catch-error-name": "off",
    "unicorn/consistent-function-scoping": "off",
    "unicorn/numeric-separators-style": "off",
    "unicorn/prefer-at": "off",
    "unicorn/prefer-string-replace-all": "off",
  },
});

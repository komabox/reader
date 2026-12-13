// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// jsdom does not lay out CSS, so assert the rules that keep the page-status
// and retry overlays usable instead of measuring the rendered box.
const css = readFileSync(join(process.cwd(), "src/styles/paged.css"), "utf8");

function bodyOf(selectorPattern: RegExp): string {
  const match = selectorPattern.exec(css);
  if (match === null) throw new Error(`missing rule: ${String(selectorPattern)}`);
  return match[1] ?? "";
}

describe("paged page status styles", () => {
  it("reserves a box for status and retry overlays in original fit", () => {
    const reserve = bodyOf(
      /\.kx-reader \.kx-page\[data-fit="original"\]:has\(> \.kx-page__error\),\s*\.kx-reader \.kx-page\[data-fit="original"\]:has\(> \.kx-page__status:not\(:empty\)\) \{([^}]*)\}/,
    );

    expect(reserve).toContain("min-width");
    expect(reserve).toContain("min-height");
  });

  it("keeps the empty status overlay from blocking the image", () => {
    expect(bodyOf(/\.kx-reader \.kx-page__status \{([^}]*)\}/)).toContain("pointer-events: none");
  });

  it("keeps the error overlay and its retry controls clickable", () => {
    expect(bodyOf(/\.kx-reader \.kx-page__error \{([^}]*)\}/)).toContain("pointer-events: auto");
  });

  it("draws the page spinner as an indeterminate ring", () => {
    const spinner = bodyOf(/\.kx-reader \.kx-page__spinner \{([^}]*)\}/);
    expect(spinner).toContain("border-radius: 50%");
    expect(spinner).toContain("border-top-color: var(--kx-accent)");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: no-preference\) \{\s*\.kx-reader \.kx-page__spinner \{\s*animation: kx-spin/s,
    );
  });
});

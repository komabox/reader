// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// jsdom does not lay out CSS, so assert the rule that keeps the rail's hover
// and focus surfaces filling the pill's rounded caps instead of leaving square
// gaps at the top and bottom.
const css = readFileSync(join(process.cwd(), "src/styles/chrome.css"), "utf8");

function bodyOf(selectorPattern: RegExp): string {
  const match = selectorPattern.exec(css);
  if (match === null) throw new Error(`missing rule: ${String(selectorPattern)}`);
  return match[1] ?? "";
}

describe("toolbar rail styles", () => {
  it("runs the buttons edge to edge so hover fills the rounded caps", () => {
    const rail = bodyOf(/\.kx-reader \.kx-toolbar-rail \{([^}]*)\}/);

    expect(rail).toContain("padding: 0;");
    expect(rail).toContain("overflow-y: auto;");
  });
});

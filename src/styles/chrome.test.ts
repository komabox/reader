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

describe("shortcuts sheet styles", () => {
  it("wraps long shortcut content instead of overflowing the narrow panel", () => {
    const cells = bodyOf(
      /\.kx-reader \.kx-shortcuts th,\s*\.kx-reader \.kx-shortcuts td \{([^}]*)\}/,
    );
    const keys = bodyOf(/\.kx-reader \.kx-shortcuts__keys \{([^}]*)\}/);

    expect(cells).toContain("overflow-wrap: anywhere");
    expect(keys).toContain("white-space: normal");
  });
});

describe("progress bar styles", () => {
  it("anchors the left-edge track flush to the viewport edge", () => {
    const left = bodyOf(/\.kx-reader \.kx-progress\[data-position="left"\] \{([^}]*)\}/);

    expect(left).toContain("left: 0;");
    expect(left).toContain("align-items: flex-start;");
    expect(left).not.toContain("padding-left");
  });

  it("keeps the track square at both ends", () => {
    const track = bodyOf(/\.kx-reader \.kx-progress__track \{([^}]*)\}/);

    expect(track).not.toContain("border-radius");
  });

  it("thickens the track for keyboard focus rather than pointer-click focus", () => {
    expect(css).toContain(".kx-reader .kx-progress:has(.kx-progress__segment:focus-visible)");
    expect(css).not.toContain(".kx-reader .kx-progress:focus-within");
  });
});

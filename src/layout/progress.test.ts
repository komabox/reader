// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { buildProgressSegments, segmentAtPoint } from "./progress";
import type { Spread } from "./spreads";

describe("buildProgressSegments", () => {
  it("splits five pages into three inclusive segments", () => {
    const spreads: Spread[] = [{ pages: [0, 1] }, { pages: [2, 3] }, { pages: [4] }];

    expect(buildProgressSegments(spreads)).toEqual([
      { spreadIndex: 0, pageStart: 0, pageEnd: 1 },
      { spreadIndex: 1, pageStart: 2, pageEnd: 3 },
      { spreadIndex: 2, pageStart: 4, pageEnd: 4 },
    ]);
  });

  it("uses reading-order bounds for reversed RTL spreads", () => {
    expect(buildProgressSegments([{ pages: [1, 0] }, { pages: [3, 2] }])).toEqual([
      { spreadIndex: 0, pageStart: 0, pageEnd: 1 },
      { spreadIndex: 1, pageStart: 2, pageEnd: 3 },
    ]);
  });

  it("returns no segments for an empty spread list", () => {
    expect(buildProgressSegments([])).toEqual([]);
  });
});

describe("segmentAtPoint", () => {
  it("floors a fraction to a segment", () => {
    expect(segmentAtPoint(0.5, 5, "ltr", false)).toBe(2);
  });

  it("flips horizontal segments for RTL mirrored tracks", () => {
    expect(segmentAtPoint(0.1, 5, "rtl", true)).toBe(4);
  });

  it("does not flip when the track is not mirrored", () => {
    expect(segmentAtPoint(0.1, 5, "rtl", false)).toBe(0);
  });

  it("clamps fractions outside the track", () => {
    expect(segmentAtPoint(-1, 5, "ltr", false)).toBe(0);
    expect(segmentAtPoint(2, 5, "ltr", false)).toBe(4);
  });

  it("returns zero when there are no segments", () => {
    expect(segmentAtPoint(0.5, 0, "ltr", false)).toBe(0);
  });
});

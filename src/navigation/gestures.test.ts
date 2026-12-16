// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { dragPreview, isTapGesture, resolveDragEnd, resolveSwipe, tapZone } from "./gestures";

const swipeBase = { dy: 4, durationMs: 300, direction: "ltr" } as const;
const previewBase = {
  dy: 0,
  width: 900,
  direction: "ltr" as const,
  canPrev: true,
  canNext: true,
};
const endBase = {
  dy: 0,
  durationMs: 600,
  width: 900,
  direction: "ltr" as const,
  canPrev: true,
  canNext: true,
};

describe("resolveSwipe", () => {
  it("turns next on a leftward swipe in ltr and inverts for rtl", () => {
    expect(resolveSwipe({ ...swipeBase, dx: -80 })).toBe("next");
    expect(resolveSwipe({ ...swipeBase, dx: -80, direction: "rtl" })).toBe("prev");
    expect(resolveSwipe({ ...swipeBase, dx: 80, direction: "rtl" })).toBe("next");
  });

  it("ignores short, slow and vertical swipes", () => {
    expect(resolveSwipe({ ...swipeBase, dx: -20 })).toBeNull();
    expect(resolveSwipe({ ...swipeBase, dx: -300, durationMs: 2000 })).toBeNull();
    expect(resolveSwipe({ ...swipeBase, dx: -80, dy: 200 })).toBeNull();
  });
});

describe("tapZone", () => {
  it("splits into thirds and guards zero width", () => {
    expect(tapZone(10, 900)).toBe("left");
    expect(tapZone(450, 900)).toBe("middle");
    expect(tapZone(890, 900)).toBe("right");
    expect(tapZone(0, 0)).toBe("middle");
  });
});

describe("isTapGesture", () => {
  it("accepts short stationary presses and rejects travel or long holds", () => {
    expect(isTapGesture({ dx: 3, dy: 4, durationMs: 249 })).toBe(true);
    expect(isTapGesture({ dx: 8, dy: 0, durationMs: 100 })).toBe(false);
    expect(isTapGesture({ dx: 0, dy: 0, durationMs: 250 })).toBe(false);
  });
});

describe("dragPreview", () => {
  it("follows horizontal drags in ltr and rtl", () => {
    const next = dragPreview({ ...previewBase, dx: -120 });
    expect(next).toMatchObject({ target: "next", offset: -120, neighbor: 780 });
    expect(next.progress).toBeCloseTo(120 / 900);

    const prev = dragPreview({ ...previewBase, dx: 120 });
    expect(prev).toMatchObject({ target: "prev", offset: 120, neighbor: -780 });

    expect(dragPreview({ ...previewBase, direction: "rtl", dx: 120 }).target).toBe("next");
    expect(dragPreview({ ...previewBase, direction: "rtl", dx: -120 }).target).toBe("prev");
  });

  it("ignores vertical, tiny, and zero-width gestures", () => {
    expect(dragPreview({ ...previewBase, dx: 120, dy: 200 })).toMatchObject({
      offset: 0,
      target: null,
      progress: 0,
    });
    expect(dragPreview({ ...previewBase, dx: 5 })).toMatchObject({ offset: 0, target: null });
    expect(dragPreview({ ...previewBase, width: 0, dx: -120 })).toMatchObject({
      offset: 0,
      target: null,
    });
  });

  it("rubber-bands at edges and clamps to one stage width", () => {
    const edge = dragPreview({ ...previewBase, canNext: false, dx: -120 });
    expect(edge).toMatchObject({ target: null, offset: -30, neighbor: 0 });

    const clamped = dragPreview({ ...previewBase, dx: -2000 });
    expect(clamped).toMatchObject({ offset: -900, neighbor: 0, progress: 1 });
  });
});

describe("resolveDragEnd", () => {
  it("commits past a fifth of the stage or on a fast fling, and snaps back otherwise", () => {
    expect(resolveDragEnd({ ...endBase, dx: -200 })).toBe("next");
    expect(resolveDragEnd({ ...endBase, dx: -100 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, dx: -100, durationMs: 200 })).toBe("next");
  });

  it("respects turn range, rtl inversion, and vertical/tiny thresholds", () => {
    expect(resolveDragEnd({ ...endBase, canPrev: false, dx: 200 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, canNext: false, dx: -200 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, canNext: false, dx: -100, durationMs: 100 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, direction: "rtl", dx: 200 })).toBe("next");
    expect(resolveDragEnd({ ...endBase, direction: "rtl", dx: -200 })).toBe("prev");
    expect(resolveDragEnd({ ...endBase, dx: -200, dy: 300 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, dx: -20 })).toBeNull();
  });
});

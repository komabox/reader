import { describe, expect, it } from "vitest";
import { resolveSwipe, tapZone } from "./swipe";

const base = { dy: 4, durationMs: 300, direction: "ltr", enabled: true } as const;

describe("resolveSwipe", () => {
  it("turns next on a leftward swipe in ltr", () => {
    expect(resolveSwipe({ ...base, dx: -80 })).toBe("next");
  });
  it("inverts for rtl", () => {
    expect(resolveSwipe({ ...base, dx: -80, direction: "rtl" })).toBe("prev");
    expect(resolveSwipe({ ...base, dx: 80, direction: "rtl" })).toBe("next");
  });
  it("ignores short, slow, vertical and disabled swipes", () => {
    expect(resolveSwipe({ ...base, dx: -20 })).toBeNull();
    expect(resolveSwipe({ ...base, dx: -300, durationMs: 2000 })).toBeNull();
    expect(resolveSwipe({ ...base, dx: -80, dy: 200 })).toBeNull();
    expect(resolveSwipe({ ...base, dx: -80, enabled: false })).toBeNull();
  });
});

describe("tapZone", () => {
  it("splits into thirds", () => {
    expect(tapZone(10, 900)).toBe("left");
    expect(tapZone(450, 900)).toBe("middle");
    expect(tapZone(890, 900)).toBe("right");
  });
  it("guards zero width", () => {
    expect(tapZone(0, 0)).toBe("middle");
  });
});

import { describe, expect, it } from "vitest";
import { dragPreview, resolveDragEnd } from "./drag";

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

describe("dragPreview", () => {
  it("follows a leftward drag toward the next spread in ltr", () => {
    const preview = dragPreview({ ...previewBase, dx: -120 });
    expect(preview.target).toBe("next");
    expect(preview.offset).toBe(-120);
    expect(preview.neighbor).toBe(780);
    expect(preview.progress).toBeCloseTo(120 / 900);
  });

  it("follows a rightward drag toward the previous spread in ltr", () => {
    const preview = dragPreview({ ...previewBase, dx: 120 });
    expect(preview.target).toBe("prev");
    expect(preview.offset).toBe(120);
    expect(preview.neighbor).toBe(-780);
  });

  it("inverts for rtl", () => {
    expect(dragPreview({ ...previewBase, direction: "rtl", dx: 120 }).target).toBe("next");
    expect(dragPreview({ ...previewBase, direction: "rtl", dx: -120 }).target).toBe("prev");
  });

  it("ignores vertical and tiny gestures", () => {
    expect(dragPreview({ ...previewBase, dx: 120, dy: 200 })).toMatchObject({
      offset: 0,
      target: null,
      progress: 0,
    });
    expect(dragPreview({ ...previewBase, dx: 5 })).toMatchObject({ offset: 0, target: null });
  });

  it("rubber-bands when there is no spread in that direction", () => {
    const preview = dragPreview({ ...previewBase, canNext: false, dx: -120 });
    expect(preview.target).toBeNull();
    expect(preview.offset).toBe(-30);
    expect(preview.neighbor).toBe(0);
  });

  it("clamps the offset to one stage width", () => {
    const preview = dragPreview({ ...previewBase, dx: -2000 });
    expect(preview.offset).toBe(-900);
    expect(preview.neighbor).toBe(0);
    expect(preview.progress).toBe(1);
  });

  it("does nothing without a measured width", () => {
    expect(dragPreview({ ...previewBase, width: 0, dx: -120 })).toMatchObject({
      offset: 0,
      target: null,
    });
  });
});

describe("resolveDragEnd", () => {
  it("commits once the drag passes a fifth of the stage", () => {
    expect(resolveDragEnd({ ...endBase, dx: -200 })).toBe("next");
  });

  it("snaps back a slow, short drag", () => {
    expect(resolveDragEnd({ ...endBase, dx: -100 })).toBeNull();
  });

  it("commits a short, fast fling", () => {
    expect(resolveDragEnd({ ...endBase, dx: -100, durationMs: 200 })).toBe("next");
  });

  it("respects the turn range", () => {
    expect(resolveDragEnd({ ...endBase, canPrev: false, dx: 200 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, canNext: false, dx: -200 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, canNext: false, dx: -100, durationMs: 100 })).toBeNull();
  });

  it("inverts for rtl", () => {
    expect(resolveDragEnd({ ...endBase, direction: "rtl", dx: 200 })).toBe("next");
    expect(resolveDragEnd({ ...endBase, direction: "rtl", dx: -200 })).toBe("prev");
  });

  it("ignores vertical and tiny gestures", () => {
    expect(resolveDragEnd({ ...endBase, dx: -200, dy: 300 })).toBeNull();
    expect(resolveDragEnd({ ...endBase, dx: -20 })).toBeNull();
  });
});

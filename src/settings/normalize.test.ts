import { describe, expect, it } from "vitest";
import { defaultSettingsFor } from "./defaults";
import { normalizeSettings } from "./normalize";

describe("defaultSettingsFor", () => {
  it("matches the desktop spec", () => {
    const s = defaultSettingsFor("desktop");
    expect(s.mode).toBe("double");
    expect(s.pagedImageSize).toBe("fit-screen");
    expect(s.stripWidth).toBe(70);
    expect(s.direction).toBe("ltr");
    expect(s.gap).toBe(0);
    expect(s.pageTurnAnimation).toBe(true);
    expect(s.progressBar).toBe("left");
    expect(s.scrollStep).toEqual({ unit: "percent", percent: 80, pixels: 600 });
    expect(s.scrollStyle).toBe("smooth");
    expect(s.autoScroll.style).toBe("continuous");
    expect(s.autoScroll.speed).toBe(120);
    expect(s.autoScroll.pageTurnInterval).toBe(10);
    expect(s.zoom).toBe(1);
  });

  it("matches the phone spec", () => {
    const s = defaultSettingsFor("phone");
    expect(s.mode).toBe("single");
    expect(s.stripWidth).toBe(100);
    expect(s.autoScroll.speed).toBe(150);
    expect(s.scrollStep.pixels).toBe(800);
    expect(s.autoScroll.pageTurnInterval).toBe(8);
  });
});

describe("normalizeSettings", () => {
  it("clamps gap to 0..32", () => {
    expect(normalizeSettings({ gap: -5 }, "desktop").gap).toBe(0);
    expect(normalizeSettings({ gap: 99 }, "desktop").gap).toBe(32);
    expect(normalizeSettings({ gap: 12 }, "desktop").gap).toBe(12);
  });

  it("snaps stripWidth to 5% steps and clamps 10..100", () => {
    expect(normalizeSettings({ stripWidth: 37 }, "desktop").stripWidth).toBe(35);
    expect(normalizeSettings({ stripWidth: 2 }, "desktop").stripWidth).toBe(10);
    expect(normalizeSettings({ stripWidth: 250 }, "desktop").stripWidth).toBe(100);
  });

  it("snaps auto speed to 10 px/s steps and clamps 20..500", () => {
    expect(normalizeSettings({ autoScroll: { speed: 123 } }, "desktop").autoScroll.speed).toBe(120);
    expect(normalizeSettings({ autoScroll: { speed: 1 } }, "desktop").autoScroll.speed).toBe(20);
    expect(normalizeSettings({ autoScroll: { speed: 9999 } }, "desktop").autoScroll.speed).toBe(
      500,
    );
  });

  it("clamps intervals", () => {
    const s = normalizeSettings({ autoScroll: { interval: 0, pageTurnInterval: 999 } }, "desktop");
    expect(s.autoScroll.interval).toBe(1);
    expect(s.autoScroll.pageTurnInterval).toBe(60);
  });

  it("snaps and clamps scroll steps", () => {
    const px = normalizeSettings({ scrollStep: { unit: "pixels", pixels: 123 } }, "desktop");
    expect(px.scrollStep.pixels).toBe(100);
    expect(px.scrollStep.unit).toBe("pixels");
    const pct = normalizeSettings({ scrollStep: { unit: "percent", percent: 33 } }, "desktop");
    expect(pct.scrollStep.percent).toBe(30);
    const low = normalizeSettings({ scrollStep: { pixels: 1 } }, "desktop");
    expect(low.scrollStep.pixels).toBe(50);
  });

  it("falls back to defaults for bad enums and wrong versions", () => {
    expect(normalizeSettings({ mode: "diagonal" }, "desktop").mode).toBe("double");
    expect(normalizeSettings({ version: 99, mode: "strip" }, "desktop").mode).toBe("double");
  });

  it("ignores non-object input", () => {
    expect(normalizeSettings(null, "phone").mode).toBe("single");
    expect(normalizeSettings("nope", "phone").mode).toBe("single");
  });

  it("keeps page turn animation on unless it is explicitly disabled", () => {
    expect(normalizeSettings({ pageTurnAnimation: false }, "desktop").pageTurnAnimation).toBe(
      false,
    );
    expect(normalizeSettings({ pageTurnAnimation: "off" }, "desktop").pageTurnAnimation).toBe(true);
  });

  it("keeps unknown and removed keys out", () => {
    const s = normalizeSettings({ bogus: true, swipeToTurnPages: false }, "desktop");
    expect(s).not.toHaveProperty("bogus");
    expect(s).not.toHaveProperty("swipeToTurnPages");
  });
});

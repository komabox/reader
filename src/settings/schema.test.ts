// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { defaultSettingsFor } from "./defaults";
import { setSetting, visibleFields } from "./schema";
import type { DeviceClass, ReaderSettings, SettingsCaps } from "./types";

const DESKTOP: SettingsCaps = { rotationLock: true, coarsePointer: false };
const COARSE: SettingsCaps = { rotationLock: false, coarsePointer: true };

function makeSettings(overrides: Partial<ReaderSettings> = {}): ReaderSettings {
  return { ...defaultSettingsFor("desktop"), ...overrides };
}

function withAutoScroll(overrides: Partial<ReaderSettings["autoScroll"]>): Partial<ReaderSettings> {
  return {
    autoScroll: { ...defaultSettingsFor("desktop").autoScroll, ...overrides },
  };
}

function keys(
  settings: ReaderSettings,
  caps: SettingsCaps = DESKTOP,
  device: DeviceClass = "desktop",
): string[] {
  return visibleFields(settings, device, caps).map((field) => field.key);
}

describe("visibleFields", () => {
  it("always includes the reading mode", () => {
    expect(keys(makeSettings({ mode: "single" }))).toContain("mode");
    expect(keys(makeSettings({ mode: "double" }))).toContain("mode");
    expect(keys(makeSettings({ mode: "strip" }))).toContain("mode");
  });

  it("shows gap only in strip mode", () => {
    expect(keys(makeSettings({ mode: "strip" }))).toContain("gap");
    expect(keys(makeSettings({ mode: "double" }))).not.toContain("gap");
    expect(keys(makeSettings({ mode: "single" }))).not.toContain("gap");
  });

  it("shows offsetDoublePage only in double mode", () => {
    expect(keys(makeSettings({ mode: "double" }))).toContain("offsetDoublePage");
    expect(keys(makeSettings({ mode: "single" }))).not.toContain("offsetDoublePage");
    expect(keys(makeSettings({ mode: "strip" }))).not.toContain("offsetDoublePage");
  });

  it("shows swipeToTurnPages only outside strip mode", () => {
    expect(keys(makeSettings({ mode: "double" }))).toContain("swipeToTurnPages");
    expect(keys(makeSettings({ mode: "single" }))).toContain("swipeToTurnPages");
    expect(keys(makeSettings({ mode: "strip" }))).not.toContain("swipeToTurnPages");
  });

  it("shows exactly one image-size control for the current mode", () => {
    const double = keys(makeSettings({ mode: "double" }));
    expect(double).toContain("pagedImageSize");
    expect(double).not.toContain("stripImageSize");

    const strip = keys(makeSettings({ mode: "strip" }));
    expect(strip).toContain("stripImageSize");
    expect(strip).not.toContain("pagedImageSize");
  });

  it("shows stripWidth only for a fit-width strip", () => {
    expect(keys(makeSettings({ mode: "strip", stripImageSize: "fit-width" }))).toContain(
      "stripWidth",
    );
    expect(keys(makeSettings({ mode: "strip", stripImageSize: "fit-height" }))).not.toContain(
      "stripWidth",
    );
    expect(keys(makeSettings({ mode: "double" }))).not.toContain("stripWidth");
  });

  it("shows stretchSmallImages only for a fine pointer and a non-original image size", () => {
    expect(keys(makeSettings({ pagedImageSize: "fit-screen" }))).toContain("stretchSmallImages");
    expect(keys(makeSettings({ pagedImageSize: "original" }))).not.toContain("stretchSmallImages");
    expect(keys(makeSettings({ mode: "strip", stripImageSize: "original" }))).not.toContain(
      "stretchSmallImages",
    );
    expect(keys(makeSettings({ pagedImageSize: "fit-screen" }), COARSE)).not.toContain(
      "stretchSmallImages",
    );
  });

  it("always shows the auto-scroll style", () => {
    expect(keys(makeSettings(withAutoScroll({ style: "continuous" })))).toContain(
      "autoScroll.style",
    );
    expect(keys(makeSettings(withAutoScroll({ style: "step" })))).toContain("autoScroll.style");
  });

  it("shows speed only for continuous auto-scroll", () => {
    expect(keys(makeSettings(withAutoScroll({ style: "continuous" })))).toContain(
      "autoScroll.speed",
    );
    expect(keys(makeSettings(withAutoScroll({ style: "step" })))).not.toContain("autoScroll.speed");
  });

  it("shows step-only fields only for step auto-scroll", () => {
    const step = keys(makeSettings(withAutoScroll({ style: "step" })));
    expect(step).toContain("autoScroll.stepUnit");
    expect(step).toContain("autoScroll.interval");

    const continuous = keys(makeSettings(withAutoScroll({ style: "continuous" })));
    expect(continuous).not.toContain("autoScroll.stepUnit");
    expect(continuous).not.toContain("autoScroll.interval");
    expect(continuous).not.toContain("autoScroll.scrollStepPercent");
  });

  it("shows scrollStepPercent only for a scrolling step", () => {
    expect(keys(makeSettings(withAutoScroll({ style: "step", stepUnit: "scroll" })))).toContain(
      "autoScroll.scrollStepPercent",
    );
    expect(keys(makeSettings(withAutoScroll({ style: "step", stepUnit: "page" })))).not.toContain(
      "autoScroll.scrollStepPercent",
    );
  });

  it("shows pageTurnInterval only outside strip mode", () => {
    expect(keys(makeSettings({ mode: "double" }))).toContain("autoScroll.pageTurnInterval");
    expect(keys(makeSettings({ mode: "strip" }))).not.toContain("autoScroll.pageTurnInterval");
  });

  it("shows lockRotation only where the platform supports it", () => {
    expect(keys(makeSettings(), DESKTOP)).toContain("lockRotation");
    expect(keys(makeSettings(), COARSE)).not.toContain("lockRotation");
  });

  it("always shows direction, progressBar and the scroll-step fields", () => {
    for (const mode of ["single", "double", "strip"] as const) {
      const visible = keys(makeSettings({ mode }));
      expect(visible).toContain("direction");
      expect(visible).toContain("progressBar");
      expect(visible).toContain("scrollStep.unit");
      expect(visible).toContain("scrollStep.percent");
      expect(visible).toContain("scrollStep.pixels");
    }
  });

  it("shows scrollStyle only for a fine-pointer strip", () => {
    expect(keys(makeSettings({ mode: "strip" }))).toContain("scrollStyle");
    expect(keys(makeSettings({ mode: "double" }))).not.toContain("scrollStyle");
    expect(keys(makeSettings({ mode: "strip" }), COARSE)).not.toContain("scrollStyle");
  });

  it("follows coarsePointer caps rather than the device class for pointer-gated fields", () => {
    const finePhone: SettingsCaps = { rotationLock: false, coarsePointer: false };
    const coarsePhone: SettingsCaps = { rotationLock: false, coarsePointer: true };
    const strip = makeSettings({ mode: "strip", stripImageSize: "fit-width" });
    const paged = makeSettings({ mode: "double", pagedImageSize: "fit-screen" });

    expect(keys(paged, finePhone, "phone")).toContain("stretchSmallImages");
    expect(keys(strip, finePhone, "phone")).toContain("scrollStyle");

    expect(keys(paged, coarsePhone, "phone")).not.toContain("stretchSmallImages");
    expect(keys(strip, coarsePhone, "phone")).not.toContain("scrollStyle");
  });

  it("returns only schema fields across every combination", () => {
    const allowed = new Set([
      "mode",
      "gap",
      "direction",
      "offsetDoublePage",
      "swipeToTurnPages",
      "pagedImageSize",
      "stripImageSize",
      "stripWidth",
      "stretchSmallImages",
      "autoScroll.style",
      "autoScroll.speed",
      "autoScroll.stepUnit",
      "autoScroll.scrollStepPercent",
      "autoScroll.interval",
      "autoScroll.pageTurnInterval",
      "lockRotation",
      "progressBar",
      "scrollStep.unit",
      "scrollStep.percent",
      "scrollStep.pixels",
      "scrollStyle",
    ]);

    for (const mode of ["single", "double", "strip"] as const) {
      for (const caps of [DESKTOP, COARSE]) {
        for (const field of visibleFields(makeSettings({ mode }), "desktop", caps)) {
          expect(allowed.has(field.key)).toBe(true);
          expect(["Layout", "Auto scroll", "Controls"]).toContain(field.group);
        }
      }
    }
  });
});

describe("setSetting", () => {
  it("sets top-level values", () => {
    const next = setSetting(makeSettings({ mode: "double" }), "mode", "strip");
    expect(next.mode).toBe("strip");
  });

  it("sets nested auto-scroll values without resetting siblings", () => {
    const base = makeSettings(
      withAutoScroll({ style: "step", stepUnit: "page", speed: 120, interval: 5 }),
    );

    const next = setSetting(base, "autoScroll.speed", 300);

    expect(next.autoScroll.speed).toBe(300);
    expect(next.autoScroll.style).toBe("step");
    expect(next.autoScroll.stepUnit).toBe("page");
    expect(next.autoScroll.interval).toBe(5);
  });

  it("sets nested scroll-step values without resetting siblings", () => {
    const base = makeSettings({ scrollStep: { unit: "percent", percent: 80, pixels: 600 } });
    const next = setSetting(base, "scrollStep.percent", 50);

    expect(next.scrollStep.percent).toBe(50);
    expect(next.scrollStep.unit).toBe("percent");
    expect(next.scrollStep.pixels).toBe(600);
  });

  it("clamps range values through normalization", () => {
    expect(setSetting(makeSettings(), "gap", 99).gap).toBe(32);
    expect(setSetting(makeSettings(), "stripWidth", 37).stripWidth).toBe(35);
    expect(setSetting(makeSettings(), "autoScroll.speed", 9999).autoScroll.speed).toBe(500);
    expect(setSetting(makeSettings(), "scrollStep.pixels", 1).scrollStep.pixels).toBe(50);
  });

  it("normalizes invalid enums to their fallback", () => {
    expect(setSetting(makeSettings({ mode: "single" }), "mode", "diagonal").mode).toBe("double");
    expect(
      setSetting(makeSettings(withAutoScroll({ style: "step" })), "autoScroll.style", "bogus")
        .autoScroll.style,
    ).toBe("continuous");
  });

  it("does not mutate the input settings", () => {
    const base = makeSettings(withAutoScroll({ speed: 120 }));
    const next = setSetting(base, "autoScroll.speed", 300);

    expect(base.autoScroll.speed).toBe(120);
    expect(next).not.toBe(base);
    expect(next.autoScroll).not.toBe(base.autoScroll);
  });

  it("accepts an optional device for normalization fallbacks", () => {
    const next = setSetting(makeSettings(), "mode", "diagonal", "phone");
    expect(next.mode).toBe("single");
  });
});

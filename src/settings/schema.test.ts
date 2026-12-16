// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { defaultSettingsFor } from "./defaults";
import { setSetting, visibleFields } from "./schema";
import type { ReaderSettings, SettingsCaps } from "./types";

const DESKTOP: SettingsCaps = { rotationLock: true, coarsePointer: false };
const COARSE: SettingsCaps = { rotationLock: false, coarsePointer: true };
const MODES = ["single", "double", "strip"] as const;

function makeSettings(overrides: Partial<ReaderSettings> = {}): ReaderSettings {
  return { ...defaultSettingsFor("desktop"), ...overrides };
}

function withAutoScroll(overrides: Partial<ReaderSettings["autoScroll"]>): Partial<ReaderSettings> {
  return {
    autoScroll: { ...defaultSettingsFor("desktop").autoScroll, ...overrides },
  };
}

function readSettingValue(settings: ReaderSettings, key: string): unknown {
  const [head, tail] = key.split(".");
  if (tail === undefined) return (settings as unknown as Record<string, unknown>)[key];
  const nested = (settings as unknown as Record<string, Record<string, unknown>>)[head ?? ""];
  return nested?.[tail];
}

function keys(settings: ReaderSettings, caps: SettingsCaps = DESKTOP): string[] {
  return visibleFields(settings, caps).map((field) => field.key);
}

describe("visibleFields", () => {
  it("always includes the reading mode and universal controls", () => {
    for (const mode of MODES) {
      const visible = keys(makeSettings({ mode }));
      for (const key of [
        "mode",
        "direction",
        "progressBar",
        "scrollStep.unit",
        "scrollStep.percent",
        "scrollStep.pixels",
      ]) {
        expect(visible).toContain(key);
      }
    }
  });

  it("shows layout fields only in the modes and image sizes that apply", () => {
    const cases: Array<{
      overrides: Partial<ReaderSettings>;
      key: string;
      expected: boolean;
    }> = [
      { overrides: { mode: "strip" }, key: "gap", expected: true },
      { overrides: { mode: "double" }, key: "gap", expected: false },
      { overrides: { mode: "single" }, key: "gap", expected: false },
      { overrides: { mode: "double" }, key: "offsetDoublePage", expected: true },
      { overrides: { mode: "single" }, key: "offsetDoublePage", expected: false },
      { overrides: { mode: "strip" }, key: "offsetDoublePage", expected: false },
      { overrides: { mode: "double" }, key: "pageTurnAnimation", expected: true },
      { overrides: { mode: "single" }, key: "pageTurnAnimation", expected: true },
      { overrides: { mode: "strip" }, key: "pageTurnAnimation", expected: false },
      { overrides: { mode: "double" }, key: "pagedImageSize", expected: true },
      { overrides: { mode: "strip" }, key: "pagedImageSize", expected: false },
      { overrides: { mode: "strip" }, key: "stripImageSize", expected: true },
      { overrides: { mode: "double" }, key: "stripImageSize", expected: false },
      {
        overrides: { mode: "strip", stripImageSize: "fit-width" },
        key: "stripWidth",
        expected: true,
      },
      {
        overrides: { mode: "strip", stripImageSize: "fit-height" },
        key: "stripWidth",
        expected: false,
      },
      { overrides: { mode: "double" }, key: "stripWidth", expected: false },
      { overrides: { mode: "double" }, key: "autoScroll.pageTurnInterval", expected: true },
      { overrides: { mode: "strip" }, key: "autoScroll.pageTurnInterval", expected: false },
    ];

    for (const { overrides, key, expected } of cases) {
      const visible = keys(makeSettings(overrides));
      if (expected) {
        expect(visible).toContain(key);
      } else {
        expect(visible).not.toContain(key);
      }
    }
  });

  it("shows auto-scroll fields only for the active style and step unit", () => {
    const continuous = keys(makeSettings(withAutoScroll({ style: "continuous" })));
    expect(continuous).toContain("autoScroll.style");
    expect(continuous).toContain("autoScroll.speed");
    expect(continuous).not.toContain("autoScroll.stepUnit");
    expect(continuous).not.toContain("autoScroll.interval");
    expect(continuous).not.toContain("autoScroll.scrollStepPercent");

    const step = keys(makeSettings(withAutoScroll({ style: "step" })));
    expect(step).toContain("autoScroll.style");
    expect(step).not.toContain("autoScroll.speed");
    expect(step).toContain("autoScroll.stepUnit");
    expect(step).toContain("autoScroll.interval");

    const stepScroll = keys(makeSettings(withAutoScroll({ style: "step", stepUnit: "scroll" })));
    expect(stepScroll).toContain("autoScroll.scrollStepPercent");

    const stepPage = keys(makeSettings(withAutoScroll({ style: "step", stepUnit: "page" })));
    expect(stepPage).not.toContain("autoScroll.scrollStepPercent");
  });

  it("gates pointer and platform fields on capabilities rather than device class", () => {
    expect(keys(makeSettings({ pagedImageSize: "fit-screen" }))).toContain("stretchSmallImages");
    expect(keys(makeSettings({ pagedImageSize: "original" }))).not.toContain("stretchSmallImages");
    expect(keys(makeSettings({ mode: "strip", stripImageSize: "original" }))).not.toContain(
      "stretchSmallImages",
    );
    expect(keys(makeSettings({ pagedImageSize: "fit-screen" }), COARSE)).not.toContain(
      "stretchSmallImages",
    );

    expect(keys(makeSettings(), DESKTOP)).toContain("lockRotation");
    expect(keys(makeSettings(), COARSE)).not.toContain("lockRotation");

    expect(keys(makeSettings({ mode: "strip" }), DESKTOP)).toContain("scrollStyle");
    expect(keys(makeSettings({ mode: "double" }), DESKTOP)).not.toContain("scrollStyle");
    expect(keys(makeSettings({ mode: "strip" }), COARSE)).not.toContain("scrollStyle");

    const finePhone: SettingsCaps = { rotationLock: false, coarsePointer: false };
    const coarsePhone: SettingsCaps = { rotationLock: false, coarsePointer: true };
    const strip = makeSettings({ mode: "strip", stripImageSize: "fit-width" });
    const paged = makeSettings({ mode: "double", pagedImageSize: "fit-screen" });

    expect(keys(paged, finePhone)).toContain("stretchSmallImages");
    expect(keys(strip, finePhone)).toContain("scrollStyle");

    expect(keys(paged, coarsePhone)).not.toContain("stretchSmallImages");
    expect(keys(strip, coarsePhone)).not.toContain("scrollStyle");
  });

  it("returns only schema fields across every combination", () => {
    const allowed = new Set([
      "mode",
      "gap",
      "direction",
      "offsetDoublePage",
      "pageTurnAnimation",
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

    for (const mode of MODES) {
      for (const caps of [DESKTOP, COARSE]) {
        for (const field of visibleFields(makeSettings({ mode }), caps)) {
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

  it("stays in parity with normalizeSettings for every schema option and range bound", () => {
    const configs = [
      makeSettings({ mode: "double", pagedImageSize: "fit-screen" }),
      makeSettings({
        mode: "strip",
        stripImageSize: "fit-width",
        ...withAutoScroll({ style: "continuous" }),
      }),
      makeSettings({
        mode: "strip",
        stripImageSize: "fit-width",
        ...withAutoScroll({ style: "step", stepUnit: "scroll" }),
      }),
    ];
    const seen = new Map<string, ReturnType<typeof visibleFields>[number]>();
    for (const cfg of configs) {
      for (const field of visibleFields(cfg, DESKTOP)) {
        seen.set(field.key, field);
      }
    }

    let checkedSelects = 0;
    let checkedRanges = 0;
    for (const field of seen.values()) {
      if (field.type === "select") {
        checkedSelects += 1;
        for (const option of field.options) {
          const updated = setSetting(makeSettings(), field.key, option.value);
          expect(readSettingValue(updated, field.key)).toBe(option.value);
        }
      } else if (field.type === "range") {
        checkedRanges += 1;
        expect(readSettingValue(setSetting(makeSettings(), field.key, field.min), field.key)).toBe(
          field.min,
        );
        expect(readSettingValue(setSetting(makeSettings(), field.key, field.max), field.key)).toBe(
          field.max,
        );
        expect(
          readSettingValue(
            setSetting(makeSettings(), field.key, field.min + field.step),
            field.key,
          ),
        ).toBe(field.min + field.step);
        expect(
          readSettingValue(
            setSetting(makeSettings(), field.key, field.min - field.step),
            field.key,
          ),
        ).toBe(field.min);
        expect(
          readSettingValue(
            setSetting(makeSettings(), field.key, field.max + field.step),
            field.key,
          ),
        ).toBe(field.max);
      }
    }
    expect(checkedSelects).toBeGreaterThan(0);
    expect(checkedRanges).toBeGreaterThan(0);
  });
});

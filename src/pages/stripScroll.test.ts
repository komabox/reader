// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { AutoScrollSettings, ReaderSettings } from "../settings/types";
import {
  advanceContinuous,
  autoIntervalMs,
  autoStepSize,
  scrollBehavior,
  stepSize,
} from "./stripScroll";

function settingsWith(auto: Partial<AutoScrollSettings> = {}): ReaderSettings {
  const base = defaultSettingsFor("desktop");
  return { ...base, autoScroll: { ...base.autoScroll, ...auto } };
}

describe("advanceContinuous", () => {
  it("advances by speed in pixels per second and clamps to [0, max]", () => {
    expect(advanceContinuous(0, 16, 120, 1000)).toBeCloseTo(1.92, 5);
    expect(advanceContinuous(990, 100, 120, 1000)).toBe(1000);
    expect(advanceContinuous(-20, 100, 120, 1000)).toBe(0);
  });
});

describe("stepSize and autoStepSize", () => {
  it("uses percentage of viewport height or fixed pixels for manual steps", () => {
    const base = defaultSettingsFor("desktop");
    expect(
      stepSize(
        { ...base, scrollStep: { unit: "percent", percent: 80, pixels: 600 } },
        { height: 800 },
      ),
    ).toBe(640);
    expect(
      stepSize(
        { ...base, scrollStep: { unit: "pixels", percent: 80, pixels: 600 } },
        { height: 800 },
      ),
    ).toBe(600);
  });

  it("uses viewport height for page auto-steps and scrollStepPercent for scroll auto-steps", () => {
    expect(autoStepSize("page", 50, 800)).toBe(800);
    expect(autoStepSize("scroll", 50, 800)).toBe(400);
  });

  it("converts auto-scroll interval seconds to milliseconds", () => {
    expect(autoIntervalMs(settingsWith({ interval: 4 }))).toBe(4000);
  });
});

describe("scrollBehavior", () => {
  it("only smooth-scrolls for smooth style, motion allowed, and non-repeated steps", () => {
    expect(scrollBehavior("smooth", { reducedMotion: false })).toBe("smooth");
    expect(scrollBehavior("smooth", { reducedMotion: false, repeat: true })).toBe("auto");
    expect(scrollBehavior("smooth", { reducedMotion: true })).toBe("auto");
    expect(scrollBehavior("instant", { reducedMotion: false })).toBe("auto");
  });
});

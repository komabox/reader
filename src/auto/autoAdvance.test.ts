// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { AutoScrollSettings, ReaderSettings } from "../settings/types";
import { advanceContinuous, autoIntervalMs, pageTurnIntervalMs, stepSize } from "./autoAdvance";

function settingsWith(auto: Partial<AutoScrollSettings> = {}): ReaderSettings {
  const base = defaultSettingsFor("desktop");
  return { ...base, autoScroll: { ...base.autoScroll, ...auto } };
}

describe("advanceContinuous", () => {
  it("advances by speed in pixels per second", () => {
    expect(advanceContinuous(0, 16, 120, 1000)).toBeCloseTo(1.92, 5);
  });

  it("clamps to the maximum scroll offset", () => {
    expect(advanceContinuous(990, 100, 120, 1000)).toBe(1000);
  });

  it("clamps to zero", () => {
    expect(advanceContinuous(-20, 100, 120, 1000)).toBe(0);
  });
});

describe("stepSize", () => {
  it("uses a percentage of the viewport height for percent units", () => {
    const base = defaultSettingsFor("desktop");
    const settings: ReaderSettings = {
      ...base,
      scrollStep: { unit: "percent", percent: 80, pixels: 600 },
    };
    expect(stepSize(settings, { height: 800 })).toBe(640);
  });

  it("uses fixed pixels for pixel units", () => {
    const base = defaultSettingsFor("desktop");
    const settings: ReaderSettings = {
      ...base,
      scrollStep: { unit: "pixels", percent: 80, pixels: 600 },
    };
    expect(stepSize(settings, { height: 800 })).toBe(600);
  });
});

describe("interval helpers", () => {
  it("converts the auto interval to milliseconds", () => {
    expect(autoIntervalMs(settingsWith({ interval: 4 }))).toBe(4000);
  });

  it("converts the page-turn interval to milliseconds", () => {
    expect(pageTurnIntervalMs(settingsWith({ pageTurnInterval: 12 }))).toBe(12_000);
  });
});

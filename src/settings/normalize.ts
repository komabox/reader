// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { defaultSettingsFor } from "./defaults";
import { SETTINGS_VERSION } from "./types";
import type { DeviceClass, ReaderSettings } from "./types";

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const snap = (n: number, lo: number, hi: number, step: number) =>
  clamp(Math.round(clamp(n, lo, hi) / step) * step, lo, hi);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const MODES = ["single", "double", "strip"] as const;
const DIRECTIONS = ["ltr", "rtl"] as const;
const PAGED_SIZES = ["fit-screen", "fit-width", "original"] as const;
const STRIP_SIZES = ["fit-width", "fit-height", "original"] as const;
const AUTO_STYLES = ["continuous", "step"] as const;
const STEP_UNITS = ["scroll", "page"] as const;
const STEP_KINDS = ["percent", "pixels"] as const;
const SCROLL_STYLES = ["smooth", "instant"] as const;
const BAR_POSITIONS = ["left", "top", "right", "bottom", "off"] as const;

export function normalizeSettings(raw: unknown, device: DeviceClass): ReaderSettings {
  const base = defaultSettingsFor(device);
  if (!isRec(raw)) return base;
  // Missing version means partial/unversioned input; an explicit wrong version is stale data.
  if ("version" in raw && raw.version !== SETTINGS_VERSION) return base;

  const auto = isRec(raw.autoScroll) ? raw.autoScroll : {};
  const step = isRec(raw.scrollStep) ? raw.scrollStep : {};

  return {
    version: SETTINGS_VERSION,
    mode: oneOf(raw.mode, MODES, base.mode),
    direction: oneOf(raw.direction, DIRECTIONS, base.direction),
    gap: clamp(Math.round(num(raw.gap, base.gap)), 0, 32),
    offsetDoublePage: bool(raw.offsetDoublePage, base.offsetDoublePage),
    swipeToTurnPages: bool(raw.swipeToTurnPages, base.swipeToTurnPages),
    pagedImageSize: oneOf(raw.pagedImageSize, PAGED_SIZES, base.pagedImageSize),
    stripImageSize: oneOf(raw.stripImageSize, STRIP_SIZES, base.stripImageSize),
    stripWidth: snap(num(raw.stripWidth, base.stripWidth), 10, 100, 5),
    stretchSmallImages: bool(raw.stretchSmallImages, base.stretchSmallImages),
    autoScroll: {
      style: oneOf(auto.style, AUTO_STYLES, base.autoScroll.style),
      speed: snap(num(auto.speed, base.autoScroll.speed), 20, 500, 10),
      stepUnit: oneOf(auto.stepUnit, STEP_UNITS, base.autoScroll.stepUnit),
      scrollStepPercent: snap(
        num(auto.scrollStepPercent, base.autoScroll.scrollStepPercent),
        10,
        100,
        10,
      ),
      interval: clamp(Math.round(num(auto.interval, base.autoScroll.interval)), 1, 30),
      pageTurnInterval: clamp(
        Math.round(num(auto.pageTurnInterval, base.autoScroll.pageTurnInterval)),
        1,
        60,
      ),
    },
    lockRotation: bool(raw.lockRotation, base.lockRotation),
    progressBar: oneOf(raw.progressBar, BAR_POSITIONS, base.progressBar),
    scrollStep: {
      unit: oneOf(step.unit, STEP_KINDS, base.scrollStep.unit),
      percent: snap(num(step.percent, base.scrollStep.percent), 10, 100, 10),
      pixels: snap(num(step.pixels, base.scrollStep.pixels), 50, 2000, 50),
    },
    scrollStyle: oneOf(raw.scrollStyle, SCROLL_STYLES, base.scrollStyle),
    zoom: 1,
  };
}

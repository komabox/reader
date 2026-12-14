// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { SETTINGS_VERSION } from "./types";
import type { DeviceClass, ReaderSettings } from "./types";

export const SETTINGS_KEY = "komabox.reader.settings.v1";

export function defaultSettingsFor(device: DeviceClass): ReaderSettings {
  const phone = device === "phone";
  return {
    version: SETTINGS_VERSION,
    mode: phone ? "single" : "double",
    direction: "ltr",
    gap: 0,
    offsetDoublePage: false,
    pageTurnAnimation: true,
    pagedImageSize: "fit-screen",
    stripImageSize: "fit-width",
    stripWidth: phone ? 100 : 70,
    stretchSmallImages: false,
    autoScroll: {
      style: "continuous",
      speed: phone ? 150 : 120,
      stepUnit: "scroll",
      scrollStepPercent: 80,
      interval: 4,
      pageTurnInterval: phone ? 8 : 10,
    },
    lockRotation: false,
    progressBar: "left",
    scrollStep: { unit: "percent", percent: 80, pixels: phone ? 800 : 600 },
    scrollStyle: "smooth",
    zoom: 1,
  };
}

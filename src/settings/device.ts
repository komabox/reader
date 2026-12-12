// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { DeviceClass } from "./types";

/**
 * Coarse device class for choosing settings defaults, safe to call during SSR.
 *
 * @example
 * ```ts
 * const device = detectDeviceClass(); // "phone" | "desktop"
 * ```
 */
export function detectDeviceClass(): DeviceClass {
  if (typeof window === "undefined") return "desktop";
  const coarse =
    typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  return coarse || window.innerWidth < 640 ? "phone" : "desktop";
}

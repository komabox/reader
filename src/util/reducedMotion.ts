// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useSyncExternalStore } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function getMediaQueryList(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia(REDUCED_MOTION_QUERY);
}

function subscribe(onStoreChange: () => void): () => void {
  const media = getMediaQueryList();
  if (media === null) return () => {};
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", onStoreChange);
    return () => media.removeEventListener("change", onStoreChange);
  }
  // Older engines only expose the deprecated listener pair.
  media.addListener(onStoreChange);
  return () => media.removeListener(onStoreChange);
}

function getSnapshot(): boolean {
  return getMediaQueryList()?.matches ?? false;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * Whether the user asked the operating system to reduce motion.
 *
 * Subscribes to the media query so a live preference change re-renders the
 * reader. Always `false` during server rendering and when `matchMedia` is
 * unavailable, so callers can treat it as a plain boolean after hydration.
 *
 * @example
 * ```ts
 * const reduced = usePrefersReducedMotion();
 * const behavior = reduced ? "auto" : "smooth";
 * ```
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

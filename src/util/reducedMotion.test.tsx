// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { usePrefersReducedMotion } from "./reducedMotion";

type ChangeListener = () => void;

function stubMatchMedia(initial: boolean) {
  const listeners = new Set<ChangeListener>();
  const media = {
    matches: initial,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: (type: string, listener: ChangeListener) => {
      if (type === "change") listeners.add(listener);
    },
    removeEventListener: (type: string, listener: ChangeListener) => {
      if (type === "change") listeners.delete(listener);
    },
    addListener: (listener: ChangeListener) => listeners.add(listener),
    removeListener: (listener: ChangeListener) => listeners.delete(listener),
    dispatchEvent: () => false,
  };
  const matchMedia = vi.fn((query: string) => ({ ...media, media: query }));
  vi.stubGlobal("matchMedia", matchMedia);
  return { media, listeners, matchMedia };
}

describe("usePrefersReducedMotion", () => {
  it("reads the media query and follows change events", () => {
    const { media, listeners } = stubMatchMedia(false);
    const { result, unmount } = renderHook(() => usePrefersReducedMotion());

    expect(result.current).toBe(false);

    act(() => {
      media.matches = true;
      for (const listener of listeners) listener();
    });

    expect(result.current).toBe(true);
    expect(listeners.size).toBe(1);

    unmount();
    expect(listeners.size).toBe(0);
  });

  it("returns false when matchMedia is unavailable", () => {
    vi.stubGlobal("matchMedia", undefined);
    const { result } = renderHook(() => usePrefersReducedMotion());

    expect(result.current).toBe(false);
  });
});

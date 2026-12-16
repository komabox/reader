// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTINGS_KEY } from "./defaults";
import { createMemoryStorage } from "./storage";
import { useReaderSettings } from "./useReaderSettings";
import type { ReaderSettingsController, UseReaderSettingsOptions } from "./useReaderSettings";

function mountSettings(initial: UseReaderSettingsOptions) {
  let current: ReaderSettingsController | null = null;
  function Probe(props: UseReaderSettingsOptions) {
    current = useReaderSettings(props);
    return null;
  }
  const view = render(<Probe {...initial} />);
  const get = () => {
    if (current === null) throw new Error("settings not mounted");
    return current;
  };
  return {
    get,
    rerender: (next: UseReaderSettingsOptions) => view.rerender(<Probe {...next} />),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("useReaderSettings", () => {
  it("applies D11 precedence: controlled > stored > defaultSettings > device", () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_KEY, JSON.stringify({ gap: 16, mode: "strip" }));

    const harness = mountSettings({
      storage,
      defaultSettings: { direction: "rtl", gap: 4 },
      settings: { mode: "single" },
    });

    // Controlled wins over stored ("single" > "strip"), stored wins over defaults (16 > 4),
    // and host defaults win over device defaults ("rtl" > "ltr").
    expect(harness.get().settings).toMatchObject({
      mode: "single",
      gap: 16,
      direction: "rtl",
    });
  });

  it("persists updates only when uncontrolled and always emits onSettingsChange", () => {
    const storage = createMemoryStorage();
    const onSettingsChange = vi.fn();

    const uncontrolled = mountSettings({ storage, onSettingsChange });
    act(() => {
      uncontrolled.get().updateSettings({ mode: "strip" });
    });
    expect(storage.getItem(SETTINGS_KEY)).toContain('"mode":"strip"');
    expect(onSettingsChange).toHaveBeenCalledWith(expect.objectContaining({ mode: "strip" }));

    const controlledStorage = createMemoryStorage();
    const onControlledChange = vi.fn();
    const controlled = mountSettings({
      storage: controlledStorage,
      settings: { mode: "strip", gap: 16 },
      onSettingsChange: onControlledChange,
    });
    act(() => {
      controlled.get().updateSettings({ direction: "rtl" });
    });
    expect(controlledStorage.getItem(SETTINGS_KEY)).toBeNull();
    // Partial patches must preserve controlled overrides rather than reverting to defaults.
    expect(onControlledChange).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "strip", gap: 16, direction: "rtl" }),
    );
  });

  it("detects phone device class and coarse pointer capability from matchMedia", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
      matches: query === "(pointer: coarse)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const harness = mountSettings({ storage: null });
    expect(harness.get().device).toBe("phone");
    expect(harness.get().caps.coarsePointer).toBe(true);
    expect(harness.get().settings.mode).toBe("single");
  });
});

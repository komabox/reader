// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { SETTINGS_KEY } from "./defaults";
import { createMemoryStorage, loadSettingsWithDefaults, saveSettings } from "./storage";

describe("loadSettingsWithDefaults", () => {
  it("returns device defaults when storage is empty, missing, or corrupt", () => {
    expect(loadSettingsWithDefaults(createMemoryStorage(), SETTINGS_KEY, "desktop").mode).toBe(
      "double",
    );
    expect(loadSettingsWithDefaults(null, SETTINGS_KEY, "phone").mode).toBe("single");

    const corrupt = createMemoryStorage();
    corrupt.setItem(SETTINGS_KEY, "{not json");
    expect(loadSettingsWithDefaults(corrupt, SETTINGS_KEY, "desktop").mode).toBe("double");
  });

  it("round-trips persisted settings and survives hostile storage", () => {
    const storage = createMemoryStorage();
    const initial = loadSettingsWithDefaults(storage, SETTINGS_KEY, "desktop");
    saveSettings(storage, SETTINGS_KEY, { ...initial, mode: "strip", stripWidth: 40 });
    expect(loadSettingsWithDefaults(storage, SETTINGS_KEY, "desktop")).toMatchObject({
      mode: "strip",
      stripWidth: 40,
    });

    const hostile = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    expect(() => loadSettingsWithDefaults(hostile, SETTINGS_KEY, "desktop")).not.toThrow();
    expect(() => saveSettings(hostile, SETTINGS_KEY, initial)).not.toThrow();
  });

  it("layers defaults over device defaults before stored values", () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_KEY, JSON.stringify({ gap: 8 }));
    const s = loadSettingsWithDefaults(storage, SETTINGS_KEY, "desktop", {
      gap: 20,
      direction: "rtl",
    });

    expect(s.gap).toBe(8);
    expect(s.direction).toBe("rtl");
  });

  it("uses host defaults when storage is empty", () => {
    const s = loadSettingsWithDefaults(createMemoryStorage(), SETTINGS_KEY, "desktop", {
      mode: "single",
      direction: "rtl",
    });

    expect(s.mode).toBe("single");
    expect(s.direction).toBe("rtl");
  });

  it("applies overrides after stored settings", () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_KEY, JSON.stringify({ gap: 8 }));
    const s = loadSettingsWithDefaults(storage, SETTINGS_KEY, "desktop", { gap: 20 }, { gap: 4 });

    expect(s.gap).toBe(4);
  });

  it("resets a stale stored version to the supplied defaults", () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_KEY, JSON.stringify({ version: 999, mode: "single" }));
    const s = loadSettingsWithDefaults(storage, SETTINGS_KEY, "desktop", { mode: "strip" });

    expect(s.mode).toBe("strip");
  });
});

import { describe, expect, it } from "vitest";
import { SETTINGS_KEY } from "./defaults";
import {
  createMemoryStorage,
  loadSettings,
  loadSettingsWithDefaults,
  saveSettings,
} from "./storage";

describe("loadSettings", () => {
  it("returns defaults when there is nothing stored", () => {
    const s = loadSettings(createMemoryStorage(), SETTINGS_KEY, "desktop");
    expect(s.mode).toBe("double");
  });

  it("round-trips", () => {
    const storage = createMemoryStorage();
    const s = loadSettings(storage, SETTINGS_KEY, "desktop");
    saveSettings(storage, SETTINGS_KEY, { ...s, mode: "strip", stripWidth: 40 });
    expect(loadSettings(storage, SETTINGS_KEY, "desktop")).toMatchObject({
      mode: "strip",
      stripWidth: 40,
    });
  });

  it("survives corrupt JSON", () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_KEY, "{not json");
    expect(loadSettings(storage, SETTINGS_KEY, "desktop").mode).toBe("double");
  });

  it("applies overrides after storage", () => {
    const storage = createMemoryStorage();
    saveSettings(storage, SETTINGS_KEY, {
      ...loadSettings(storage, SETTINGS_KEY, "desktop"),
      gap: 20,
    });
    const s = loadSettings(storage, SETTINGS_KEY, "desktop", { gap: 4 });
    expect(s.gap).toBe(4);
  });

  it("works with no storage", () => {
    expect(loadSettings(null, SETTINGS_KEY, "phone").mode).toBe("single");
  });

  it("never throws when storage throws", () => {
    const hostile = {
      getItem() {
        throw new Error("blocked");
      },
      setItem() {
        throw new Error("blocked");
      },
    };
    expect(() => loadSettings(hostile, SETTINGS_KEY, "desktop")).not.toThrow();
    expect(() =>
      saveSettings(hostile, SETTINGS_KEY, loadSettings(null, SETTINGS_KEY, "desktop")),
    ).not.toThrow();
  });
});

describe("loadSettingsWithDefaults", () => {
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

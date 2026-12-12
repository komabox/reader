// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderStorage } from "../types";
import { normalizeSettings } from "./normalize";
import { type DeviceClass, type ReaderSettings, SETTINGS_VERSION } from "./types";

/**
 * In-memory {@link ReaderStorage}; useful for tests and for hosts without persistence.
 *
 * @example
 * ```ts
 * const storage = createMemoryStorage();
 * saveSettings(storage, SETTINGS_KEY, defaultSettingsFor("desktop"));
 * ```
 */
export function createMemoryStorage(): ReaderStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

/**
 * Read, normalize, and optionally override persisted settings. Never throws: a
 * missing, corrupt, or blocked store yields the device defaults.
 *
 * @example
 * ```ts
 * const settings = loadSettings(storage, SETTINGS_KEY, detectDeviceClass());
 * ```
 */
export function loadSettings(
  storage: ReaderStorage | null | undefined,
  key: string,
  device: DeviceClass,
  overrides?: Partial<ReaderSettings>,
): ReaderSettings {
  let parsed: unknown;
  try {
    const raw = storage?.getItem(key);
    if (raw !== null && raw !== undefined) parsed = JSON.parse(raw);
  } catch {
    // Unreadable or corrupt storage falls back to defaults.
    parsed = undefined;
  }
  const normalized = normalizeSettings(parsed, device);
  if (!overrides) return normalized;
  return normalizeSettings({ ...normalized, ...overrides, version: SETTINGS_VERSION }, device);
}

/**
 * Persist settings. Never throws, so persistence failures cannot break the reader.
 *
 * @example
 * ```ts
 * saveSettings(storage, SETTINGS_KEY, nextSettings);
 * ```
 */
export function saveSettings(
  storage: ReaderStorage | null | undefined,
  key: string,
  settings: ReaderSettings,
): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(settings));
  } catch {
    // Blocked or full storage is ignored.
  }
}

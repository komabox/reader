// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderStorage } from "../types";
import { defaultSettingsFor } from "./defaults";
import { normalizeSettings } from "./normalize";
import { SETTINGS_VERSION } from "./types";
import type { DeviceClass, ReaderSettings } from "./types";

type SettingsRecord = Record<string, unknown>;

function isRecord(value: unknown): value is SettingsRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStored(storage: ReaderStorage | null | undefined, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    if (raw === null || raw === undefined) return undefined;
    return JSON.parse(raw);
  } catch {
    // Unreadable or corrupt storage falls back to defaults.
    return undefined;
  }
}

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
  const normalized = normalizeSettings(readStored(storage, key), device);
  if (!overrides) return normalized;
  return normalizeSettings({ ...normalized, ...overrides, version: SETTINGS_VERSION }, device);
}

/**
 * Read persisted settings with D11 precedence: host defaults layer over device
 * defaults, stored values override those defaults, and `overrides` (controlled
 * settings) win last.
 *
 * Unlike {@link loadSettings}, whose optional overrides apply *after* storage,
 * this helper applies `defaults` *before* storage so a persisted partial object
 * inherits the host's defaults while persisted fields still win.
 *
 * @example
 * ```ts
 * const settings = loadSettingsWithDefaults(
 *   storage,
 *   SETTINGS_KEY,
 *   detectDeviceClass(),
 *   { direction: "rtl" },
 * );
 * ```
 */
export function loadSettingsWithDefaults(
  storage: ReaderStorage | null | undefined,
  key: string,
  device: DeviceClass,
  defaults?: Partial<ReaderSettings>,
  overrides?: Partial<ReaderSettings>,
): ReaderSettings {
  const deviceDefaults = defaultSettingsFor(device);
  const base =
    defaults === undefined
      ? deviceDefaults
      : normalizeSettings({ ...deviceDefaults, ...defaults, version: SETTINGS_VERSION }, device);

  const stored = readStored(storage, key);
  const fresh = isRecord(stored) && (!("version" in stored) || stored.version === SETTINGS_VERSION);
  const merged = fresh
    ? normalizeSettings({ ...base, ...stored, version: SETTINGS_VERSION }, device)
    : base;

  if (overrides === undefined) return merged;
  return normalizeSettings({ ...merged, ...overrides, version: SETTINGS_VERSION }, device);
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

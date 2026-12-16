// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReaderProps, ReaderStorage } from "../types";
import { defaultSettingsFor, SETTINGS_KEY } from "./defaults";
import { normalizeSettings } from "./normalize";
import { loadSettingsWithDefaults, saveSettings } from "./storage";
import type { DeviceClass, ReaderSettings, SettingsCaps } from "./types";
import { SETTINGS_VERSION } from "./types";

function resolveLocalStorage(): ReaderStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Options for {@link useReaderSettings}. */
export interface UseReaderSettingsOptions {
  settings?: ReaderProps["settings"] | undefined;
  defaultSettings?: ReaderProps["defaultSettings"] | undefined;
  storage?: ReaderProps["storage"] | undefined;
  storageKey?: ReaderProps["storageKey"] | undefined;
  onSettingsChange?: ReaderProps["onSettingsChange"] | undefined;
}

/** Runtime settings, device class, and detected browser capabilities. */
export interface ReaderSettingsController {
  device: DeviceClass;
  caps: SettingsCaps;
  settings: ReaderSettings;
  updateSettings: (patch: Partial<ReaderSettings>) => void;
}

/**
 * Own the reader's D11 settings lifecycle: client-side device & capability
 * detection, defaults layering, storage persistence (disabled when controlled),
 * normalization, and `onSettingsChange` emission.
 *
 * Intentionally does not import `schema.ts`, keeping panel metadata strictly
 * inside the lazy `SettingsPanel` chunk.
 */
export function useReaderSettings({
  settings: controlledSettings,
  defaultSettings,
  storage: propsStorage,
  storageKey = SETTINGS_KEY,
  onSettingsChange,
}: UseReaderSettingsOptions): ReaderSettingsController {
  const [device, setDevice] = useState<DeviceClass>("desktop");
  const [caps, setCaps] = useState<SettingsCaps>({
    rotationLock: false,
    coarsePointer: false,
  });
  const [storedSettings, setStoredSettings] = useState<ReaderSettings>(() =>
    defaultSettingsFor("desktop"),
  );

  const defaultsKey = JSON.stringify(defaultSettings ?? null);
  const propsStorageRef = useRef(propsStorage);
  propsStorageRef.current = propsStorage;
  const defaultsRef = useRef(defaultSettings);
  defaultsRef.current = defaultSettings;
  const storageKeyRef = useRef(storageKey);
  storageKeyRef.current = storageKey;
  const activeStorageRef = useRef<ReaderStorage | null>(null);
  const deviceRef = useRef(device);
  deviceRef.current = device;

  // D11: host defaults layer over device defaults before storage is read.
  // Runs in an effect so localStorage and browser globals stay SSR-safe.
  // storageKey/defaultsKey intentionally reload persisted settings through refs.
  useEffect(() => {
    const coarse =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    const nextDevice: DeviceClass =
      typeof window !== "undefined" && (coarse || window.innerWidth < 640) ? "phone" : "desktop";
    const storage =
      propsStorageRef.current === undefined ? resolveLocalStorage() : propsStorageRef.current;
    activeStorageRef.current = storage;
    deviceRef.current = nextDevice;
    setDevice(nextDevice);
    setStoredSettings(
      loadSettingsWithDefaults(storage, storageKeyRef.current, nextDevice, defaultsRef.current),
    );
    const orientation = typeof screen === "undefined" ? undefined : screen.orientation;
    const rotationLock =
      typeof (orientation as { lock?: unknown } | undefined)?.lock === "function";
    setCaps({ rotationLock, coarsePointer: nextDevice === "phone" });
  }, [defaultsKey, storageKey]);

  const settings = useMemo(() => {
    if (controlledSettings === undefined) return storedSettings;
    // Controlled settings override both host defaults and stored values.
    return normalizeSettings({ ...storedSettings, ...controlledSettings }, device);
  }, [controlledSettings, storedSettings, device]);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const updateSettings = useCallback(
    (patch: Partial<ReaderSettings>) => {
      const next = normalizeSettings(
        { ...settingsRef.current, ...patch, version: SETTINGS_VERSION },
        deviceRef.current,
      );
      settingsRef.current = next;
      setStoredSettings(next);
      if (controlledSettings === undefined) {
        saveSettings(activeStorageRef.current, storageKeyRef.current, next);
      }
      onSettingsChange?.(next);
    },
    [controlledSettings, onSettingsChange],
  );

  return { device, caps, settings, updateSettings };
}

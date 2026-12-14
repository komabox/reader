// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { normalizeSettings } from "./normalize";
import type { DeviceClass, ReaderSettings, SettingsCaps } from "./types";

/**
 * Section heading groups shown in the settings panel.
 *
 * @example
 * ```ts
 * const group: SettingGroup = "Layout";
 * ```
 */
export type SettingGroup = "Layout" | "Auto scroll" | "Controls";

/**
 * Icon identifiers available to choice options. The label stays the option's
 * accessible name; the icon replaces it visually.
 */
export type SettingOptionIcon =
  | "progress-left"
  | "progress-top"
  | "progress-right"
  | "progress-bottom"
  | "progress-off";

/**
 * One option in a choice-backed setting.
 *
 * @example
 * ```ts
 * const option: SettingOption = { value: "double", label: "Double page" };
 * ```
 */
export interface SettingOption {
  value: string;
  /** English default label; hosts override it through `SettingsPanel` labels. */
  label: string;
  /** Renders an icon-only segment while `label` remains the accessible name. */
  icon?: SettingOptionIcon | undefined;
}

interface SettingFieldBase {
  /** Dot path into {@link ReaderSettings}, such as `"autoScroll.speed"`. */
  key: string;
  /** English default label; hosts override it through `SettingsPanel` labels. */
  label: string;
  group: SettingGroup;
  /** Visibility predicate; omitted fields are always shown. */
  when?: ((settings: ReaderSettings) => boolean) | undefined;
}

/** A setting rendered as a segmented radio group. */
export interface SelectSettingField extends SettingFieldBase {
  type: "select";
  options: readonly SettingOption[];
}

/** A setting rendered as a checkbox. */
export interface ToggleSettingField extends SettingFieldBase {
  type: "toggle";
}

/** A setting rendered as a range slider with a visible value. */
export interface RangeSettingField extends SettingFieldBase {
  type: "range";
  min: number;
  max: number;
  step: number;
  unit?: string | undefined;
}

/**
 * Schema entry for one settings control.
 *
 * @example
 * ```ts
 * const field: SettingField = {
 *   type: "range",
 *   key: "gap",
 *   label: "Gap between pages",
 *   group: "Layout",
 *   min: 0,
 *   max: 32,
 *   step: 1,
 *   unit: "px",
 * };
 * ```
 */
export type SettingField = SelectSettingField | ToggleSettingField | RangeSettingField;

const MODE_OPTIONS: readonly SettingOption[] = [
  { value: "single", label: "Single page" },
  { value: "double", label: "Double page" },
  { value: "strip", label: "Long strip" },
];

const DIRECTION_OPTIONS: readonly SettingOption[] = [
  { value: "ltr", label: "Left to right" },
  { value: "rtl", label: "Right to left" },
];

const PAGED_SIZE_OPTIONS: readonly SettingOption[] = [
  { value: "fit-screen", label: "Fit screen" },
  { value: "fit-width", label: "Fit width" },
  { value: "original", label: "Original" },
];

const STRIP_SIZE_OPTIONS: readonly SettingOption[] = [
  { value: "fit-width", label: "Fit width" },
  { value: "fit-height", label: "Fit height" },
  { value: "original", label: "Original" },
];

const AUTO_STYLE_OPTIONS: readonly SettingOption[] = [
  { value: "continuous", label: "Continuous" },
  { value: "step", label: "Step" },
];

const STEP_UNIT_OPTIONS: readonly SettingOption[] = [
  { value: "scroll", label: "Scroll step" },
  { value: "page", label: "One page" },
];

const PROGRESS_OPTIONS: readonly SettingOption[] = [
  { value: "left", label: "Left", icon: "progress-left" },
  { value: "top", label: "Top", icon: "progress-top" },
  { value: "right", label: "Right", icon: "progress-right" },
  { value: "bottom", label: "Bottom", icon: "progress-bottom" },
  { value: "off", label: "Off", icon: "progress-off" },
];

const SCROLL_STEP_OPTIONS: readonly SettingOption[] = [
  { value: "percent", label: "Percent" },
  { value: "pixels", label: "Pixels" },
];

const SCROLL_STYLE_OPTIONS: readonly SettingOption[] = [
  { value: "smooth", label: "Smooth" },
  { value: "instant", label: "Instant" },
];

function imageSizeFor(
  settings: ReaderSettings,
): ReaderSettings["pagedImageSize"] | ReaderSettings["stripImageSize"] {
  return settings.mode === "strip" ? settings.stripImageSize : settings.pagedImageSize;
}

/**
 * Fields that apply to the current settings, device class and platform
 * capabilities, in display order.
 *
 * Implements the reader spec's conditional settings: strip-only layout fields,
 * continuous-vs-step auto-scroll fields, desktop-only scroll style, and
 * capability-gated rotation lock. Pointer-gated fields follow
 * `caps.coarsePointer` only; the Reader folds the device class into that flag.
 * `device` is kept for call-site compatibility and future defaults.
 *
 * @example
 * ```ts
 * const fields = visibleFields(settings, "desktop", {
 *   rotationLock: true,
 *   coarsePointer: false,
 * });
 * ```
 */
export function visibleFields(
  settings: ReaderSettings,
  _device: DeviceClass,
  caps: SettingsCaps,
): SettingField[] {
  const fields: SettingField[] = [
    {
      type: "select",
      key: "mode",
      label: "Reading mode",
      group: "Layout",
      options: MODE_OPTIONS,
    },
    {
      type: "range",
      key: "gap",
      label: "Gap between pages",
      group: "Layout",
      min: 0,
      max: 32,
      step: 1,
      unit: "px",
      when: (current) => current.mode === "strip",
    },
    {
      type: "select",
      key: "direction",
      label: "Page order",
      group: "Layout",
      options: DIRECTION_OPTIONS,
    },
    {
      type: "toggle",
      key: "offsetDoublePage",
      label: "Offset double pages",
      group: "Layout",
      when: (current) => current.mode === "double",
    },
    {
      type: "toggle",
      key: "pageTurnAnimation",
      label: "Page turn animation",
      group: "Layout",
      when: (current) => current.mode !== "strip",
    },
    {
      type: "select",
      key: "pagedImageSize",
      label: "Image size (paged)",
      group: "Layout",
      options: PAGED_SIZE_OPTIONS,
      when: (current) => current.mode !== "strip",
    },
    {
      type: "select",
      key: "stripImageSize",
      label: "Image size (strip)",
      group: "Layout",
      options: STRIP_SIZE_OPTIONS,
      when: (current) => current.mode === "strip",
    },
    {
      type: "range",
      key: "stripWidth",
      label: "Strip width",
      group: "Layout",
      min: 10,
      max: 100,
      step: 5,
      unit: "%",
      when: (current) => current.mode === "strip" && current.stripImageSize === "fit-width",
    },
    {
      type: "toggle",
      key: "stretchSmallImages",
      label: "Stretch small images",
      group: "Layout",
      when: (current) => !caps.coarsePointer && imageSizeFor(current) !== "original",
    },
    {
      type: "select",
      key: "autoScroll.style",
      label: "Style",
      group: "Auto scroll",
      options: AUTO_STYLE_OPTIONS,
    },
    {
      type: "range",
      key: "autoScroll.speed",
      label: "Speed",
      group: "Auto scroll",
      min: 20,
      max: 500,
      step: 10,
      unit: "px/s",
      when: (current) => current.autoScroll.style === "continuous",
    },
    {
      type: "select",
      key: "autoScroll.stepUnit",
      label: "Each step",
      group: "Auto scroll",
      options: STEP_UNIT_OPTIONS,
      when: (current) => current.autoScroll.style === "step",
    },
    {
      type: "range",
      key: "autoScroll.scrollStepPercent",
      label: "Scroll step",
      group: "Auto scroll",
      min: 10,
      max: 100,
      step: 10,
      unit: "%",
      when: (current) =>
        current.autoScroll.style === "step" && current.autoScroll.stepUnit === "scroll",
    },
    {
      type: "range",
      key: "autoScroll.interval",
      label: "Every",
      group: "Auto scroll",
      min: 1,
      max: 30,
      step: 1,
      unit: "s",
      when: (current) => current.autoScroll.style === "step",
    },
    {
      type: "range",
      key: "autoScroll.pageTurnInterval",
      label: "Turn the page every",
      group: "Auto scroll",
      min: 1,
      max: 60,
      step: 1,
      unit: "s",
      when: (current) => current.mode !== "strip",
    },
    {
      type: "toggle",
      key: "lockRotation",
      label: "Lock rotation",
      group: "Controls",
      when: () => caps.rotationLock,
    },
    {
      type: "select",
      key: "progressBar",
      label: "Progress bar position",
      group: "Controls",
      options: PROGRESS_OPTIONS,
    },
    {
      type: "select",
      key: "scrollStep.unit",
      label: "Scroll step unit",
      group: "Controls",
      options: SCROLL_STEP_OPTIONS,
    },
    {
      type: "range",
      key: "scrollStep.percent",
      label: "Scroll step (%)",
      group: "Controls",
      min: 10,
      max: 100,
      step: 10,
      unit: "%",
    },
    {
      type: "range",
      key: "scrollStep.pixels",
      label: "Scroll step (px)",
      group: "Controls",
      min: 50,
      max: 2000,
      step: 50,
      unit: "px",
    },
    {
      type: "select",
      key: "scrollStyle",
      label: "Scroll style",
      group: "Controls",
      options: SCROLL_STYLE_OPTIONS,
      when: (current) => current.mode === "strip" && !caps.coarsePointer,
    },
  ];

  return fields.filter((field) => field.when === undefined || field.when(settings));
}

type MutableRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is MutableRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Apply one setting by dot path, then normalize the result. Nested objects are
 * copied so sibling values survive and the input settings are never mutated.
 *
 * @example
 * ```ts
 * setSetting(settings, "autoScroll.speed", 300);
 * setSetting(settings, "gap", 99).gap; // 32
 * ```
 */
export function setSetting(
  settings: ReaderSettings,
  key: string,
  value: unknown,
  device: DeviceClass = "desktop",
): ReaderSettings {
  const draft: ReaderSettings = {
    ...settings,
    autoScroll: { ...settings.autoScroll },
    scrollStep: { ...settings.scrollStep },
  };

  const parts = key.split(".").filter((part) => part.length > 0);
  if (parts.length === 0) return normalizeSettings(draft, device);

  let cursor: MutableRecord = { ...draft };
  const root = cursor;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index];
    if (part === undefined) break;

    const current = cursor[part];
    const next: MutableRecord = isRecord(current) ? { ...current } : {};
    cursor[part] = next;
    cursor = next;
  }

  const last = parts.at(-1);
  if (last !== undefined) cursor[last] = value;

  return normalizeSettings(root, device);
}

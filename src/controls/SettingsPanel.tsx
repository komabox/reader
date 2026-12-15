// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useId } from "react";
import type { ReactNode } from "react";
import { setSetting, visibleFields } from "../settings/schema";
import type { SettingField, SettingGroup, SettingOptionIcon } from "../settings/schema";
import type { DeviceClass, ReaderMessages, ReaderSettings, SettingsCaps } from "../settings/types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { CloseIcon } from "./CloseIcon";
import { CheckIcon, ProgressBarIcon } from "./Icons";

/**
 * Host overrides for the settings panel's English schema copy. Keys are the
 * stable schema identifiers, so overrides survive copy changes.
 *
 * @example
 * ```tsx
 * const labels: SettingsPanelLabels = {
 *   groups: { Layout: "Disposition" },
 *   fields: { mode: "Mode de lecture" },
 *   options: { double: "Double page" },
 * };
 * ```
 */
export interface SettingsPanelLabels {
  /** Group headings keyed by {@link SettingGroup}. */
  groups?: Partial<Record<SettingGroup, string>>;
  /** Field labels keyed by the setting's dot path, such as `"autoScroll.speed"`. */
  fields?: Partial<Record<string, string>>;
  /** Choice option labels keyed by the option value, such as `"double"`. */
  options?: Partial<Record<string, string>>;
}

/** Props for {@link SettingsPanel}. */
export interface SettingsPanelProps {
  settings: ReaderSettings;
  device: DeviceClass;
  caps: SettingsCaps;
  /**
   * Panel title and close-button copy. Defaults to {@link DEFAULT_MESSAGES};
   * the Reader passes its merged host messages through this prop.
   */
  messages?: Pick<ReaderMessages, "settings" | "close">;
  /** Optional copy overrides for groups, fields and choice options. */
  labels?: SettingsPanelLabels | undefined;
  /** Receives the complete, normalized settings object after a change. */
  onChange: (next: ReaderSettings) => void;
  onClose: () => void;
  /**
   * Inline rotation-lock failure copy. Rendered as an alert while non-null and
   * cleared by the Reader when the setting is turned off.
   */
  rotationError?: string | null | undefined;
}

const GROUP_ORDER: readonly SettingGroup[] = ["Layout", "Auto scroll", "Controls"];

const OPTION_ICONS: Record<SettingOptionIcon, ReactNode> = {
  "progress-left": <ProgressBarIcon edge="left" />,
  "progress-top": <ProgressBarIcon edge="top" />,
  "progress-right": <ProgressBarIcon edge="right" />,
  "progress-bottom": <ProgressBarIcon edge="bottom" />,
  "progress-off": <ProgressBarIcon edge="off" />,
};

function readValue(settings: ReaderSettings, key: string): unknown {
  let cursor: unknown = settings;
  for (const part of key.split(".")) {
    if (typeof cursor !== "object" || cursor === null || Array.isArray(cursor)) return undefined;
    cursor = Object.entries(cursor).find(([name]) => name === part)?.[1];
  }
  return cursor;
}

function formatRangeValue(value: unknown, unit: string | undefined): string {
  const text = typeof value === "number" ? String(value) : "";
  return unit === undefined ? text : `${text}${unit}`;
}

/**
 * Schema-driven settings panel. Only fields whose visibility rules pass are
 * rendered, grouped under Layout, Auto scroll and Controls. Toggles are real
 * checkboxes, choice fields are native radio groups styled as segmented
 * controls, and ranges show their current value with its unit.
 *
 * The schema ships English labels; hosts can override groups, fields and choice
 * options through {@link SettingsPanelProps.labels} without touching the
 * frozen {@link ReaderMessages} contract.
 *
 * @example
 * ```tsx
 * <SettingsPanel
 *   settings={settings}
 *   device={device}
 *   caps={{ rotationLock: true, coarsePointer: false }}
 *   onChange={updateSettings}
 *   onClose={closePanel}
 * />
 * ```
 */
export function SettingsPanel({
  settings,
  device,
  caps,
  messages = DEFAULT_MESSAGES,
  labels,
  onChange,
  onClose,
  rotationError = null,
}: SettingsPanelProps) {
  const fields = visibleFields(settings, device, caps);
  const uid = useId();
  // Scoped ids keep two readers on one page from colliding.
  const idPrefix = `kx-${uid.replaceAll(/[^a-zA-Z0-9_-]/g, "")}`;

  const fieldId = (key: string) => `${idPrefix}-setting-${key.replaceAll(".", "-")}`;
  const groupId = (group: SettingGroup) =>
    `${idPrefix}-settings-${group.toLowerCase().replaceAll(/\s+/g, "-")}`;
  const fieldLabel = (field: SettingField) => labels?.fields?.[field.key] ?? field.label;
  const optionLabel = (value: string, fallback: string) => labels?.options?.[value] ?? fallback;

  const emit = (key: string, value: unknown) => {
    onChange(setSetting(settings, key, value, device));
  };

  const renderField = (field: SettingField) => {
    const id = fieldId(field.key);
    const value = readValue(settings, field.key);

    if (field.type === "toggle") {
      return (
        <div className="kx-settings-row" key={field.key}>
          <label htmlFor={id}>{fieldLabel(field)}</label>
          <span className="kx-settings-check">
            <input
              id={id}
              className="kx-settings-checkbox"
              type="checkbox"
              checked={value === true}
              onChange={(event) => emit(field.key, event.target.checked)}
            />
            <CheckIcon />
          </span>
        </div>
      );
    }

    if (field.type === "select") {
      const labelId = `${id}-label`;
      return (
        <div className="kx-settings-row kx-settings-row--segmented" key={field.key}>
          <span id={labelId} className="kx-settings-label">
            {fieldLabel(field)}
          </span>
          <div
            id={id}
            className="kx-settings-segmented"
            role="radiogroup"
            aria-labelledby={labelId}
          >
            {field.options.map((option, index) => {
              const optionId = `${id}-option-${index}`;
              const label = optionLabel(option.value, option.label);
              const icon = option.icon === undefined ? undefined : OPTION_ICONS[option.icon];
              return (
                <label
                  className="kx-settings-segment"
                  key={option.value}
                  title={icon === undefined ? undefined : label}
                >
                  <input
                    id={optionId}
                    type="radio"
                    name={id}
                    value={option.value}
                    checked={value === option.value}
                    onChange={() => emit(field.key, option.value)}
                  />
                  <span className="kx-settings-segment__label">{icon ?? label}</span>
                  {icon === undefined ? null : <span className="kx-sr-only">{label}</span>}
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    const numericValue = typeof value === "number" ? value : field.min;
    const progress = Math.min(
      100,
      Math.max(0, ((numericValue - field.min) / (field.max - field.min)) * 100),
    );

    return (
      <div className="kx-settings-row" key={field.key}>
        <label htmlFor={id}>{fieldLabel(field)}</label>
        <span className="kx-settings-control">
          <span className="kx-settings-range-wrap">
            <span className="kx-settings-range-fill" style={{ width: `${progress}%` }} />
            <input
              id={id}
              className="kx-settings-range"
              type="range"
              min={field.min}
              max={field.max}
              step={field.step}
              value={numericValue}
              onChange={(event) => emit(field.key, event.target.valueAsNumber)}
            />
          </span>
          <output className="kx-settings-value" htmlFor={id}>
            {formatRangeValue(value, field.unit)}
          </output>
        </span>
      </div>
    );
  };

  return (
    <div className="kx-panel" role="dialog" aria-modal="true" aria-label={messages.settings}>
      <div className="kx-panel__header">
        <h2 className="kx-panel__title">{messages.settings}</h2>
        <button
          type="button"
          className="kx-icon-button"
          aria-label={messages.close}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      <div className="kx-panel__body">
        {rotationError === null ? null : (
          <p className="kx-settings-error" role="alert">
            {rotationError}
          </p>
        )}
        {GROUP_ORDER.map((group) => {
          const groupFields = fields.filter((field) => field.group === group);
          if (groupFields.length === 0) return null;
          const headingId = groupId(group);
          return (
            <section className="kx-settings-group" key={group} aria-labelledby={headingId}>
              <h3 id={headingId} className="kx-settings-group__title">
                {labels?.groups?.[group] ?? group}
              </h3>
              {groupFields.map((field) => renderField(field))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default SettingsPanel;

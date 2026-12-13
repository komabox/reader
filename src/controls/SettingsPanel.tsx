// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useId } from "react";
import { setSetting, visibleFields } from "../settings/schema";
import type { SettingField, SettingGroup } from "../settings/schema";
import type { DeviceClass, ReaderMessages, ReaderSettings, SettingsCaps } from "../settings/types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { CloseIcon } from "./CloseIcon";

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
  /** Select option labels keyed by the option value, such as `"double"`. */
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
  /** Optional copy overrides for groups, fields and select options. */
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
 * rendered, grouped under Layout, Auto scroll and Controls. Every control is
 * labelled through `htmlFor`, toggles are real checkboxes, and ranges show their
 * current value with its unit.
 *
 * The schema ships English labels; hosts can override groups, fields and select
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
          <input
            id={id}
            className="kx-settings-checkbox"
            type="checkbox"
            checked={value === true}
            onChange={(event) => emit(field.key, event.target.checked)}
          />
        </div>
      );
    }

    if (field.type === "select") {
      return (
        <div className="kx-settings-row" key={field.key}>
          <label htmlFor={id}>{fieldLabel(field)}</label>
          <select
            id={id}
            className="kx-settings-select"
            value={typeof value === "string" ? value : ""}
            onChange={(event) => emit(field.key, event.target.value)}
          >
            {field.options.map((option) => (
              <option key={option.value} value={option.value}>
                {optionLabel(option.value, option.label)}
              </option>
            ))}
          </select>
        </div>
      );
    }

    return (
      <div className="kx-settings-row" key={field.key}>
        <label htmlFor={id}>{fieldLabel(field)}</label>
        <span className="kx-settings-control">
          <input
            id={id}
            className="kx-settings-range"
            type="range"
            min={field.min}
            max={field.max}
            step={field.step}
            value={typeof value === "number" ? value : field.min}
            onChange={(event) => emit(field.key, event.target.valueAsNumber)}
          />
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

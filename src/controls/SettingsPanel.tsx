// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import {
  type SettingField,
  type SettingGroup,
  setSetting,
  visibleFields,
} from "../settings/schema";
import type { DeviceClass, ReaderSettings, SettingsCaps } from "../settings/types";
import { CloseIcon } from "./Icons";

/** Props for {@link SettingsPanel}. */
export interface SettingsPanelProps {
  settings: ReaderSettings;
  device: DeviceClass;
  caps: SettingsCaps;
  /** Receives the complete, normalized settings object after a change. */
  onChange: (next: ReaderSettings) => void;
  onClose: () => void;
}

const GROUP_ORDER: readonly SettingGroup[] = ["Layout", "Auto scroll", "Controls"];

function fieldId(key: string): string {
  return `kx-setting-${key.replace(/\./g, "-")}`;
}

function groupId(group: SettingGroup): string {
  return `kx-settings-${group.toLowerCase().replace(/\s+/g, "-")}`;
}

function readValue(settings: ReaderSettings, key: string): unknown {
  let cursor: unknown = settings;
  for (const part of key.split(".")) {
    if (typeof cursor !== "object" || cursor === null) return undefined;
    cursor = (cursor as Record<string, unknown>)[part];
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
export function SettingsPanel({ settings, device, caps, onChange, onClose }: SettingsPanelProps) {
  const fields = visibleFields(settings, device, caps);

  const emit = (key: string, value: unknown) => {
    onChange(setSetting(settings, key, value, device));
  };

  const renderField = (field: SettingField) => {
    const id = fieldId(field.key);
    const value = readValue(settings, field.key);

    if (field.type === "toggle") {
      return (
        <div className="kx-settings-row" key={field.key}>
          <label htmlFor={id}>{field.label}</label>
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
          <label htmlFor={id}>{field.label}</label>
          <select
            id={id}
            className="kx-settings-select"
            value={typeof value === "string" ? value : ""}
            onChange={(event) => emit(field.key, event.target.value)}
          >
            {field.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      );
    }

    return (
      <div className="kx-settings-row" key={field.key}>
        <label htmlFor={id}>{field.label}</label>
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
    <div className="kx-panel" role="dialog" aria-label="Settings">
      <div className="kx-panel__header">
        <h2 className="kx-panel__title">Settings</h2>
        <button type="button" className="kx-icon-button" aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div className="kx-panel__body">
        {GROUP_ORDER.map((group) => {
          const groupFields = fields.filter((field) => field.group === group);
          if (groupFields.length === 0) return null;
          const headingId = groupId(group);
          return (
            <section className="kx-settings-group" key={group} aria-labelledby={headingId}>
              <h3 id={headingId} className="kx-settings-group__title">
                {group}
              </h3>
              {groupFields.map((field) => renderField(field))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

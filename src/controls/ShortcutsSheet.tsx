// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useId } from "react";
import type { ReaderMessages } from "../settings/types";
import { DEFAULT_MESSAGES, formatMessage } from "../util/i18n";
import { CloseIcon } from "./CloseIcon";

declare const __KOMABOX_VERSION__: string | undefined;

const version: string = typeof __KOMABOX_VERSION__ === "string" ? __KOMABOX_VERSION__ : "0.0.0-dev";

/** Stable identifiers for every shortcut row, used as label override keys. */
export type ShortcutRowId =
  | "strip-scroll-keys"
  | "strip-space"
  | "strip-jump"
  | "paged-turn"
  | "paged-space"
  | "paged-toggle-offset"
  | "chapter-prev-next"
  | "auto-play"
  | "open-chapters"
  | "open-comments"
  | "open-settings"
  | "toggle-fullscreen"
  | "toggle-chrome"
  | "open-shortcuts"
  | "close-panel";

/** Column headings for the shortcuts table. */
export interface ShortcutsSheetHeadings {
  /** Defaults to `"Context"`. */
  context: string;
  /** Defaults to `"Keys"`. */
  keys: string;
  /** Defaults to `"Action"`. */
  action: string;
}

/** Overridable row copy; missing fields keep the English defaults. */
export interface ShortcutsRowLabels {
  /** Row context, such as `"Long strip"`. */
  context: string;
  /** Row description, such as `"Scroll one step"`. */
  action: string;
}

/** Overridable copy for the Help dialog's Komabox Reader section. */
export interface ShortcutsSheetAboutLabels {
  /** Section heading; defaults to `"Komabox Reader"`. */
  heading: string;
  /** Template: `"Version {version}"`. */
  versionLabel: string;
  /** License line; defaults to `"MIT License"`. */
  license: string;
  /** Documentation link text; defaults to `"Documentation"`. */
  docs: string;
  /** Repository link text; defaults to `"GitHub"`. */
  repository: string;
}

/**
 * Host overrides for the Help dialog's English copy. Shortcut keys are stable
 * row identifiers, so overrides survive wording changes.
 *
 * Defaults:
 * - Headings: `Context`, `Keys`, `Action`.
 * - Row contexts: `Paged`, `Paged (double)`, `Long strip`, `All`.
 * - Row descriptions: one per keymap action, such as `Scroll one step` or
 *   `Previous or next page`.
 * - Gesture note: `Double tap in the middle of the page to hide or show the controls.`
 * - Komabox Reader section: `Komabox Reader`, and the package
 *   version/license/links.
 *
 * @example
 * ```tsx
 * const labels: ShortcutsSheetLabels = {
 *   headings: { context: "Contexte", keys: "Touches", action: "Action" },
 *   rows: { "open-settings": { context: "Partout", action: "Réglages" } },
 *   about: { heading: "À propos", docs: "Documentation" },
 * };
 * ```
 */
export interface ShortcutsSheetLabels {
  /** Column headings; omitted entries keep the English defaults. */
  headings?: Partial<ShortcutsSheetHeadings> | undefined;
  /** Row copy keyed by {@link ShortcutRowId}; omitted entries keep the defaults. */
  rows?: Partial<Record<ShortcutRowId, Partial<ShortcutsRowLabels>>> | undefined;
  /** Gesture note under the shortcuts table; defaults to the middle double-tap hint. */
  note?: string | undefined;
  /** Komabox Reader section copy; omitted entries keep the English defaults. */
  about?: Partial<ShortcutsSheetAboutLabels> | undefined;
}

/** Props for {@link ShortcutsSheet}. */
export interface ShortcutsSheetProps {
  /** Close the sheet. */
  onClose: () => void;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?: Pick<ReaderMessages, "help" | "shortcuts" | "close"> | undefined;
  /** Optional overrides for the table headings, row copy, and Komabox Reader section. */
  labels?: ShortcutsSheetLabels | undefined;
  /** Row ids to omit, such as shortcuts whose panel the host did not supply. */
  hiddenRows?: readonly ShortcutRowId[] | undefined;
  /** Extra classes appended to the panel. */
  className?: string | undefined;
}

interface ShortcutRow {
  id: ShortcutRowId;
  context: string;
  keys: readonly string[];
  action: string;
}

/** The Appendix A keymap, grouped by reading mode. */
const SHORTCUTS: readonly ShortcutRow[] = [
  { id: "paged-turn", context: "Paged", keys: ["←", "→"], action: "Previous or next page" },
  { id: "paged-space", context: "Paged", keys: ["Space"], action: "Next page" },
  {
    id: "paged-toggle-offset",
    context: "Paged (double)",
    keys: ["G"],
    action: "Toggle offset pages",
  },
  {
    id: "strip-scroll-keys",
    context: "Long strip",
    keys: ["↑", "↓", "PgUp", "PgDn"],
    action: "Scroll one step",
  },
  { id: "strip-space", context: "Long strip", keys: ["Space"], action: "Scroll one step" },
  {
    id: "strip-jump",
    context: "Long strip",
    keys: ["Home", "End"],
    action: "Jump to the top or bottom",
  },
  {
    id: "chapter-prev-next",
    context: "All",
    keys: ["[", "]"],
    action: "Previous or next chapter",
  },
  { id: "auto-play", context: "All", keys: ["P"], action: "Play or pause auto scroll" },
  { id: "open-chapters", context: "All", keys: ["C"], action: "Chapter list" },
  { id: "open-comments", context: "All", keys: ["M"], action: "Comments" },
  { id: "open-settings", context: "All", keys: ["S"], action: "Settings" },
  { id: "toggle-fullscreen", context: "All", keys: ["F"], action: "Fullscreen" },
  { id: "toggle-chrome", context: "All", keys: ["X"], action: "Hide or show controls" },
  { id: "open-shortcuts", context: "All", keys: ["?", "H"], action: "Help" },
  { id: "close-panel", context: "All", keys: ["Esc"], action: "Close a panel" },
];

const ABOUT_DEFAULTS = {
  heading: "Komabox Reader",
  versionLabel: "Version {version}",
  license: "MIT License",
  docs: "Documentation",
  repository: "GitHub",
} as const;

const DEFAULT_GESTURE_NOTE = "Double tap in the middle of the page to hide or show the controls.";

const DOCS_URL = "https://komabox.github.io/reader/";
const REPOSITORY_URL = "https://github.com/komabox/reader";

/**
 * Modal Help dialog with the reader's keyboard map and a Komabox Reader section
 * with package details and links.
 *
 * Keys are marked up with `<kbd>` and the whole map is a real table so screen
 * readers can move between context, keys and action columns.
 *
 * @example
 * ```tsx
 * <ShortcutsSheet messages={messages} onClose={closePanel} />
 * ```
 */
export function ShortcutsSheet({
  onClose,
  messages = DEFAULT_MESSAGES,
  labels,
  hiddenRows,
  className,
}: ShortcutsSheetProps) {
  const uid = useId();
  const idPrefix = `kx-${uid.replaceAll(/[^a-zA-Z0-9_-]/g, "")}`;
  const shortcutsHeadingId = `${idPrefix}-help-shortcuts`;
  const aboutHeadingId = `${idPrefix}-help-about`;
  const heading = (key: keyof ShortcutsSheetHeadings, fallback: string) =>
    labels?.headings?.[key] ?? fallback;
  const about = (key: keyof ShortcutsSheetAboutLabels, fallback: string) =>
    labels?.about?.[key] ?? fallback;
  const rows =
    hiddenRows === undefined ? SHORTCUTS : SHORTCUTS.filter((row) => !hiddenRows.includes(row.id));
  const versionText = formatMessage(about("versionLabel", ABOUT_DEFAULTS.versionLabel), {
    version,
  });

  return (
    <div
      className={["kx-panel", className].filter(Boolean).join(" ")}
      role="dialog"
      aria-modal="true"
      aria-label={messages.help}
    >
      <div className="kx-panel__header">
        <h2 className="kx-panel__title">{messages.help}</h2>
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
        <section className="kx-help-section" aria-labelledby={shortcutsHeadingId}>
          <h3 className="kx-help-section__title" id={shortcutsHeadingId}>
            {messages.shortcuts}
          </h3>
          <table className="kx-shortcuts">
            <thead>
              <tr>
                <th scope="col">{heading("context", "Context")}</th>
                <th scope="col">{heading("keys", "Keys")}</th>
                <th scope="col">{heading("action", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{labels?.rows?.[row.id]?.context ?? row.context}</th>
                  <td className="kx-shortcuts__keys">
                    {row.keys.map((key) => (
                      <span key={key}>
                        {row.keys.indexOf(key) > 0 ? " / " : null}
                        <kbd>{key}</kbd>
                      </span>
                    ))}
                  </td>
                  <td>{labels?.rows?.[row.id]?.action ?? row.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="kx-help-note">{labels?.note ?? DEFAULT_GESTURE_NOTE}</p>
        </section>
        <section className="kx-help-section" aria-labelledby={aboutHeadingId}>
          <h3 className="kx-help-section__title" id={aboutHeadingId}>
            {about("heading", ABOUT_DEFAULTS.heading)}
          </h3>
          <div className="kx-about">
            <p className="kx-about__meta">
              <span>{versionText}</span>
              <span aria-hidden="true">·</span>
              <span>{about("license", ABOUT_DEFAULTS.license)}</span>
            </p>
            <p className="kx-about__links">
              <a href={DOCS_URL} target="_blank" rel="noreferrer">
                {about("docs", ABOUT_DEFAULTS.docs)}
              </a>
              <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
                {about("repository", ABOUT_DEFAULTS.repository)}
              </a>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

export default ShortcutsSheet;

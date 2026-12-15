// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderMessages } from "../settings/types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { CloseIcon } from "./CloseIcon";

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

/**
 * Host overrides for the shortcuts sheet's English table copy. Keys are stable
 * row identifiers, so overrides survive wording changes.
 *
 * Defaults:
 * - Headings: `Context`, `Keys`, `Action`.
 * - Row contexts: `Paged`, `Paged (double)`, `Long strip`, `All`.
 * - Row descriptions: one per keymap action, such as `Scroll one step` or
 *   `Previous or next page`.
 *
 * @example
 * ```tsx
 * const labels: ShortcutsSheetLabels = {
 *   headings: { context: "Contexte", keys: "Touches", action: "Action" },
 *   rows: { "open-settings": { context: "Partout", action: "Réglages" } },
 * };
 * ```
 */
export interface ShortcutsSheetLabels {
  /** Column headings; omitted entries keep the English defaults. */
  headings?: Partial<ShortcutsSheetHeadings> | undefined;
  /** Row copy keyed by {@link ShortcutRowId}; omitted entries keep the defaults. */
  rows?: Partial<Record<ShortcutRowId, Partial<ShortcutsRowLabels>>> | undefined;
}

/** Props for {@link ShortcutsSheet}. */
export interface ShortcutsSheetProps {
  /** Close the sheet. */
  onClose: () => void;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?: Pick<ReaderMessages, "shortcuts" | "close"> | undefined;
  /** Optional overrides for the table headings and row copy. */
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
  { id: "open-shortcuts", context: "All", keys: ["?", "H"], action: "Keyboard shortcuts" },
  { id: "close-panel", context: "All", keys: ["Esc"], action: "Close a panel" },
];

/**
 * Modal sheet listing the reader's keyboard map.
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
  const heading = (key: keyof ShortcutsSheetHeadings, fallback: string) =>
    labels?.headings?.[key] ?? fallback;
  const rows =
    hiddenRows === undefined ? SHORTCUTS : SHORTCUTS.filter((row) => !hiddenRows.includes(row.id));

  return (
    <div
      className={["kx-panel", className].filter(Boolean).join(" ")}
      role="dialog"
      aria-modal="true"
      aria-label={messages.shortcuts}
    >
      <div className="kx-panel__header">
        <h2 className="kx-panel__title">{messages.shortcuts}</h2>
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
      </div>
    </div>
  );
}

export default ShortcutsSheet;

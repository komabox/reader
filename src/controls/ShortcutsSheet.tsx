// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderMessages } from "../settings/types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { CloseIcon } from "./Icons";

/** Props for {@link ShortcutsSheet}. */
export interface ShortcutsSheetProps {
  /** Close the sheet. */
  onClose: () => void;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?: Pick<ReaderMessages, "shortcuts" | "close"> | undefined;
  /** Extra classes appended to the panel. */
  className?: string | undefined;
}

interface ShortcutRow {
  context: string;
  keys: readonly string[];
  action: string;
}

/** The Appendix A keymap, grouped by reading mode. */
const SHORTCUTS: readonly ShortcutRow[] = [
  { context: "Long strip", keys: ["↑", "↓", "PgUp", "PgDn"], action: "Scroll one step" },
  { context: "Long strip", keys: ["Space"], action: "Scroll one step" },
  { context: "Long strip", keys: ["Home", "End"], action: "Jump to the top or bottom" },
  { context: "Paged", keys: ["←", "→"], action: "Previous or next page" },
  { context: "Paged", keys: ["Space"], action: "Next page" },
  { context: "Paged (double)", keys: ["G"], action: "Toggle offset pages" },
  { context: "Everywhere", keys: ["[", "]"], action: "Previous or next chapter" },
  { context: "Everywhere", keys: ["P"], action: "Play or pause auto scroll" },
  { context: "Everywhere", keys: ["C"], action: "Chapter list" },
  { context: "Everywhere", keys: ["M"], action: "Comments" },
  { context: "Everywhere", keys: ["S"], action: "Settings" },
  { context: "Everywhere", keys: ["F"], action: "Fullscreen" },
  { context: "Everywhere", keys: ["X"], action: "Hide or show controls" },
  { context: "Everywhere", keys: ["?", "H"], action: "Keyboard shortcuts" },
  { context: "Everywhere", keys: ["Esc"], action: "Close a panel" },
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
  className,
}: ShortcutsSheetProps) {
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
              <th scope="col">Context</th>
              <th scope="col">Keys</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {SHORTCUTS.map((row) => (
              <tr key={`${row.context}-${row.keys.join("-")}-${row.action}`}>
                <th scope="row">{row.context}</th>
                <td className="kx-shortcuts__keys">
                  {row.keys.map((key) => (
                    <span key={key}>
                      {row.keys.indexOf(key) > 0 ? " / " : null}
                      <kbd>{key}</kbd>
                    </span>
                  ))}
                </td>
                <td>{row.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

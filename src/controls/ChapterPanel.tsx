// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderMessages } from "../settings/types";
import type { ChapterRef } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { CloseIcon } from "./CloseIcon";

/** Props for {@link ChapterPanel}. */
export interface ChapterPanelProps {
  /** Chapters supplied by the host source; may be empty. */
  refs: readonly ChapterRef[];
  /** Id of the chapter currently open, highlighted with `aria-current`. */
  currentId?: string | undefined;
  /** Called with the clicked chapter ref. */
  onSelect: (ref: ChapterRef) => void;
  /** Close the panel. */
  onClose: () => void;
  /** Whether the list is still loading; renders a busy status. */
  loading?: boolean | undefined;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?: Pick<ReaderMessages, "chapters" | "close"> | undefined;
  /** Extra classes appended to the panel. */
  className?: string | undefined;
}

function entryLabel(ref: ChapterRef): string {
  if (ref.name !== undefined && ref.name.length > 0) return ref.name;
  if (ref.number !== undefined) return String(ref.number);
  return ref.id;
}

/**
 * Side panel listing the chapters available from `source.loadChapterList`.
 *
 * The open chapter carries `aria-current="true"`, entries are buttons labelled
 * from their number, name or id, and a busy status covers the initial load.
 *
 * @example
 * ```tsx
 * <ChapterPanel
 *   refs={chapters}
 *   currentId={chapter.id}
 *   loading={loading}
 *   onSelect={(ref) => onChapterRequest(ref, "next")}
 *   onClose={closePanel}
 * />
 * ```
 */
export function ChapterPanel({
  refs,
  currentId,
  onSelect,
  onClose,
  loading = false,
  messages = DEFAULT_MESSAGES,
  className,
}: ChapterPanelProps) {
  return (
    <div
      className={["kx-panel", className].filter(Boolean).join(" ")}
      role="dialog"
      aria-modal="true"
      aria-label={messages.chapters}
      aria-busy={loading ? true : undefined}
    >
      <div className="kx-panel__header">
        <h2 className="kx-panel__title">{messages.chapters}</h2>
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
        {loading ? (
          <div className="kx-panel__status" role="status" aria-busy="true">
            <span className="kx-panel__spinner" aria-hidden="true" />
            <span className="kx-sr-only">{messages.chapters}</span>
          </div>
        ) : (
          <ul className="kx-chapter-list">
            {refs.map((ref) => (
              <li key={ref.id}>
                <button
                  type="button"
                  className="kx-chapter-list__item"
                  aria-current={ref.id === currentId ? "true" : undefined}
                  onClick={() => onSelect(ref)}
                >
                  {entryLabel(ref)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

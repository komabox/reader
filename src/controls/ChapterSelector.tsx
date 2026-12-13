// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderMessages } from "../settings/types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

/** Props for {@link ChapterSelector}. */
export interface ChapterSelectorProps {
  /** Visible chapter label, usually the loaded chapter name. */
  label: string;
  /** Request the previous chapter; omitted means the direction is unavailable. */
  onPrev?: (() => void) | undefined;
  /** Request the next chapter; omitted means the direction is unavailable. */
  onNext?: (() => void) | undefined;
  /** Open the chapter list; when omitted the label is not interactive. */
  onOpenChapters?: (() => void) | undefined;
  /** Sit below a host-provided header instead of the reader's top edge. */
  belowHeader?: boolean | undefined;
  /** Whether the selector is revealed; hidden selectors fade out but stay mounted. */
  visible?: boolean | undefined;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?: Pick<ReaderMessages, "prevChapter" | "nextChapter"> | undefined;
  /** Extra classes appended to the selector. */
  className?: string | undefined;
}

/**
 * Top-docked chapter selector: previous and next chevrons around the current
 * chapter label.
 *
 * @example
 * ```tsx
 * <ChapterSelector label="Ch. 2" onPrev={prev} onNext={next} />
 * ```
 */
export function ChapterSelector({
  label,
  onPrev,
  onNext,
  onOpenChapters,
  belowHeader = false,
  visible = true,
  messages = DEFAULT_MESSAGES,
  className,
}: ChapterSelectorProps) {
  return (
    <div
      className={[
        "kx-chapter-selector",
        belowHeader ? "kx-chapter-selector--below-header" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-visible={visible ? "true" : "false"}
    >
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.prevChapter}
        disabled={onPrev === undefined}
        onClick={onPrev}
      >
        <ChevronLeftIcon />
      </button>
      {onOpenChapters === undefined ? (
        <span className="kx-chapter-selector__label" title={label}>
          {label}
        </span>
      ) : (
        <button
          type="button"
          className="kx-chapter-selector__label kx-chapter-selector__label--button"
          aria-haspopup="dialog"
          title={label}
          onClick={onOpenChapters}
        >
          {label}
        </button>
      )}
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.nextChapter}
        disabled={onNext === undefined}
        onClick={onNext}
      >
        <ChevronRightIcon />
      </button>
    </div>
  );
}

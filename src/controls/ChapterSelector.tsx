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
  /** Show a spinner in place of the label, named by `label` for assistive tech. */
  loading?: boolean | undefined;
  /** Sit below a host-provided header instead of the reader's top edge. */
  belowHeader?: boolean | undefined;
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
  loading = false,
  belowHeader = false,
  messages = DEFAULT_MESSAGES,
  className,
}: ChapterSelectorProps) {
  const content = loading ? (
    <>
      <span className="kx-chapter-selector__spinner" aria-hidden="true" />
      <span className="kx-sr-only">{label}</span>
    </>
  ) : (
    label
  );
  const labelClass = [
    "kx-chapter-selector__label",
    loading ? "kx-chapter-selector__label--loading" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={[
        "kx-chapter-selector",
        belowHeader ? "kx-chapter-selector--below-header" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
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
        <span className={labelClass} title={label}>
          {content}
        </span>
      ) : (
        <button
          type="button"
          className={`${labelClass} kx-chapter-selector__label--button`}
          aria-haspopup="dialog"
          title={label}
          onClick={onOpenChapters}
        >
          {content}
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

export default ChapterSelector;

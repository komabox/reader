// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReactNode } from "react";
import type { ReaderMessages } from "../settings/types";
import type { ChapterRef, ReaderChapter } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";

/** Props for {@link EndCard}. */
export interface EndCardProps {
  /** Chapter that just ended; supplies the label and neighbouring refs. */
  chapter: ReaderChapter;
  /** Active page index in reading order. */
  currentPage: number;
  /** Total pages in the chapter. */
  pageCount: number;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?:
    | Pick<ReaderMessages, "endOfChapter" | "prevChapter" | "nextChapter" | "close">
    | undefined;
  /** Request the previous chapter, receiving its ref. */
  onPrev: (ref: ChapterRef) => void;
  /** Request the next chapter, receiving its ref. */
  onNext: (ref: ChapterRef) => void;
  /** Hide the card; advancing past the chapter again reopens it. */
  onDismiss: () => void;
  /** Replaces the built-in card when supplied. */
  endCard?: ((ctx: { chapter: ReaderChapter }) => ReactNode) | undefined;
  /** Extra classes appended to the card. */
  className?: string | undefined;
}

function hasText(value: string | number | undefined): value is string | number {
  return value !== undefined && String(value).length > 0;
}

function chapterTitle(chapter: ReaderChapter): string {
  if (hasText(chapter.name)) return String(chapter.name);
  if (hasText(chapter.number)) return String(chapter.number);
  return chapter.id;
}

function chapterMeta(chapter: ReaderChapter): string | undefined {
  const parts: string[] = [];
  if (hasText(chapter.volume)) parts.push(String(chapter.volume));
  // The name already carries the title; show the number alongside it.
  if (hasText(chapter.name) && hasText(chapter.number)) parts.push(String(chapter.number));
  return parts.length === 0 ? undefined : parts.join(" · ");
}

/**
 * Full-stage card shown after the reader advances past the last page of a
 * chapter.
 *
 * Renders the chapter label with its volume/number, previous and next chapter
 * buttons (disabled when the chapter has no ref) and a dismiss button. The
 * Reader mounts it when the final spread is left, so the last page always stays
 * visible; it only appears when `currentPage` is the final page of a non-empty
 * chapter.
 *
 * @example
 * ```tsx
 * <EndCard
 *   chapter={chapter}
 *   currentPage={pageCount - 1}
 *   pageCount={pageCount}
 *   onPrev={(ref) => onChapterRequest(ref, "prev")}
 *   onNext={(ref) => onChapterRequest(ref, "next")}
 *   onDismiss={() => setEndCardDismissed(true)}
 * />
 * ```
 */
export function EndCard({
  chapter,
  currentPage,
  pageCount,
  messages = DEFAULT_MESSAGES,
  onPrev,
  onNext,
  onDismiss,
  endCard,
  className,
}: EndCardProps) {
  // The host supplies the card content; keep the built-in shell so it stacks
  // above the page view and inherits the end-card placement and styling.
  if (endCard !== undefined) return <div className="kx-end-card">{endCard({ chapter })}</div>;
  if (pageCount <= 0 || currentPage !== pageCount - 1) return null;

  const prev = chapter.prev ?? null;
  const next = chapter.next ?? null;
  const meta = chapterMeta(chapter);

  return (
    <section
      className={["kx-end-card", className].filter(Boolean).join(" ")}
      aria-label={messages.endOfChapter}
    >
      <p className="kx-end-card__kicker">{messages.endOfChapter}</p>
      <h2 className="kx-end-card__title">{chapterTitle(chapter)}</h2>
      {meta === undefined ? null : <p className="kx-end-card__meta">{meta}</p>}
      <div className="kx-end-card__actions">
        <button
          type="button"
          className="kx-button"
          disabled={prev === null}
          onClick={() => {
            if (prev !== null) onPrev(prev);
          }}
        >
          {messages.prevChapter}
        </button>
        <button
          type="button"
          className="kx-button"
          disabled={next === null}
          onClick={() => {
            if (next !== null) onNext(next);
          }}
        >
          {messages.nextChapter}
        </button>
        <button type="button" className="kx-button" onClick={onDismiss}>
          {messages.close}
        </button>
      </div>
    </section>
  );
}

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReactNode } from "react";
import type { ReaderMessages } from "../settings/types";
import type { ChapterRef, ReaderChapter } from "../types";
import { DEFAULT_MESSAGES, formatMessage } from "../util/i18n";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";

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
    | Pick<
        ReaderMessages,
        "endOfChapter" | "prevChapterShort" | "nextChapterShort" | "close" | "chapterNumber"
      >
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

function chapterRefLabel(ref: ChapterRef): string {
  if (hasText(ref.name)) return String(ref.name);
  if (hasText(ref.number)) return String(ref.number);
  return ref.id;
}

function chapterMeta(
  chapter: ReaderChapter,
  messages: Pick<ReaderMessages, "chapterNumber">,
): string | undefined {
  const parts: string[] = [];
  if (hasText(chapter.volume)) parts.push(String(chapter.volume));
  // The name carries the title; label the number so the line reads as metadata.
  if (hasText(chapter.name) && hasText(chapter.number)) {
    parts.push(formatMessage(messages.chapterNumber, { number: String(chapter.number) }));
  }
  return parts.length === 0 ? undefined : parts.join(" · ");
}

/**
 * Full-stage card shown after the reader advances past the last page of a
 * chapter.
 *
 * Renders the chapter label with its volume/number, previous and next chapter
 * cards (disabled with a dash when the chapter has no ref) and a dismiss
 * button. The Reader mounts it when the final spread is left, so the last page
 * always stays visible; it only appears when `currentPage` is the final page of
 * a non-empty chapter.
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
  const meta = chapterMeta(chapter, messages);
  const navItems = [
    {
      direction: "prev",
      ref: prev,
      eyebrow: messages.prevChapterShort,
      icon: <ChevronLeftIcon />,
    },
    {
      direction: "next",
      ref: next,
      eyebrow: messages.nextChapterShort,
      icon: <ChevronRightIcon />,
    },
  ] as const;

  return (
    <section
      className={["kx-end-card", className].filter(Boolean).join(" ")}
      aria-label={messages.endOfChapter}
    >
      <p className="kx-end-card__kicker">{messages.endOfChapter}</p>
      <h2 className="kx-end-card__title">{chapterTitle(chapter)}</h2>
      {meta === undefined ? null : <p className="kx-end-card__meta">{meta}</p>}
      <div className="kx-end-card__chapters">
        {navItems.map(({ direction, ref, eyebrow, icon }) => (
          <button
            key={direction}
            type="button"
            className={`kx-chapter-nav kx-chapter-nav--${direction}`}
            disabled={ref === null}
            onClick={() => {
              if (ref === null) return;
              if (direction === "prev") onPrev(ref);
              else onNext(ref);
            }}
          >
            <span className="kx-chapter-nav__chevron" aria-hidden="true">
              {icon}
            </span>
            <span className="kx-chapter-nav__text">
              <span className="kx-chapter-nav__eyebrow">{eyebrow}</span>{" "}
              <span className="kx-chapter-nav__label">
                {ref === null ? "—" : chapterRefLabel(ref)}
              </span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="kx-end-card__dismiss" onClick={onDismiss}>
        {messages.close}
      </button>
    </section>
  );
}

export default EndCard;

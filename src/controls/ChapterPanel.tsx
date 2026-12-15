// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReaderMessages } from "../settings/types";
import type { ChapterRef } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { sortChapters } from "../util/sortChapters";
import type { ChapterSort } from "../util/sortChapters";
import { CloseIcon } from "./CloseIcon";

type ChapterPanelMessageKey =
  | "chapters"
  | "close"
  | "searchChapters"
  | "sortNewest"
  | "sortOldest"
  | "noChaptersMatch";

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
  /** User-visible copy; omitted entries fall back to {@link DEFAULT_MESSAGES}. */
  messages?: Partial<Pick<ReaderMessages, ChapterPanelMessageKey>> | undefined;
  /** Extra classes appended to the panel. */
  className?: string | undefined;
}

function entryLabel(ref: ChapterRef): string {
  if (ref.name !== undefined && ref.name.length > 0) return ref.name;
  if (ref.number !== undefined) return String(ref.number);
  return ref.id;
}

/**
 * Centers a chapter row inside the panel's own scroll container.
 *
 * `scrollIntoView` would also scroll ancestor scrollers. The panel slides in
 * with a transform, which counts as scrollable overflow on the reader shell, so
 * the row sits outside the viewport for the length of the entrance animation
 * and the shell would shift sideways before it clamps back. Scroll the body
 * directly instead, clamping to its scroll range like the strip does.
 */
function centerRow(row: HTMLElement): void {
  const body = row.closest<HTMLElement>(".kx-panel__body");
  if (body === null) return;
  const maxTop = Math.max(0, body.scrollHeight - body.clientHeight);
  const rowRect = row.getBoundingClientRect();
  const bodyRect = body.getBoundingClientRect();
  const rowCenter = body.scrollTop + rowRect.top - bodyRect.top + rowRect.height / 2;
  const top = rowCenter - body.clientHeight / 2;
  const nextTop = Math.max(0, Math.min(maxTop, top));
  const previousScrollBehavior = body.style.scrollBehavior;
  body.style.scrollBehavior = "auto";
  try {
    body.scrollTop = nextTop;
  } finally {
    body.style.scrollBehavior = previousScrollBehavior;
  }
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function SortIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={14}
      height={14}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
    >
      <path d="M8 6h13M8 12h9M8 18h5" />
    </svg>
  );
}

/**
 * Side panel listing the chapters available from `source.loadChapterList`.
 *
 * The open chapter carries `aria-current="true"`, entries are buttons labelled
 * from their number, name or id, and a busy status covers the initial load.
 * A search field filters the list by that label, and the sort button toggles
 * between newest-first (the default) and oldest-first by chapter number.
 *
 * @example
 * ```tsx
 * <ChapterPanel
 *   refs={chapters}
 *   currentId={chapter.id}
 *   loading={loading}
 *   messages={{ searchChapters: "Find a chapter" }}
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
  messages,
  className,
}: ChapterPanelProps) {
  const copy = { ...DEFAULT_MESSAGES, ...messages };
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ChapterSort>("newest");
  const currentRef = useRef<HTMLButtonElement | null>(null);

  // A reload replaces the list while the panel stays open; drop a stale query.
  useEffect(() => {
    if (loading) setQuery("");
  }, [loading]);

  const ordered = useMemo(() => sortChapters(refs, sort), [refs, sort]);

  // A long list can open far from the chapter being read. Center the current
  // row once the list is available and whenever the current chapter or order
  // changes; typing a search query deliberately leaves the scroll position alone.
  // Layout timing keeps the panel from showing the top of the list for a frame.
  useLayoutEffect(() => {
    if (loading) return;
    const current = currentRef.current;
    if (current !== null) centerRow(current);
  }, [currentId, loading, ordered]);

  const normalizedQuery = query.trim().toLowerCase();
  const visible =
    normalizedQuery === ""
      ? ordered
      : ordered.filter((ref) => entryLabel(ref).toLowerCase().includes(normalizedQuery));
  const sortLabel = sort === "newest" ? copy.sortNewest : copy.sortOldest;

  return (
    <div
      className={["kx-panel", className].filter(Boolean).join(" ")}
      role="dialog"
      aria-modal="true"
      aria-label={copy.chapters}
      aria-busy={loading ? true : undefined}
    >
      <div className="kx-panel__header">
        <h2 className="kx-panel__title">{copy.chapters}</h2>
        <button type="button" className="kx-icon-button" aria-label={copy.close} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      {loading ? (
        <div className="kx-panel__body">
          <div className="kx-panel__status" role="status" aria-busy="true">
            <span className="kx-panel__spinner" aria-hidden="true" />
            <span className="kx-sr-only">{copy.chapters}</span>
          </div>
        </div>
      ) : (
        <>
          {refs.length > 0 ? (
            <div className="kx-chapter-controls">
              <label className="kx-chapter-search">
                <SearchIcon />
                <input
                  type="search"
                  value={query}
                  placeholder={copy.searchChapters}
                  aria-label={copy.searchChapters}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="kx-chapter-sort"
                data-direction={sort}
                onClick={() => setSort((current) => (current === "newest" ? "oldest" : "newest"))}
              >
                <SortIcon />
                <span>{sortLabel}</span>
              </button>
            </div>
          ) : null}
          <div className="kx-panel__body">
            {visible.length > 0 ? (
              <ul className="kx-chapter-list">
                {visible.map((ref) => {
                  const label = entryLabel(ref);
                  const hasContent = ref.content !== undefined && ref.content !== null;
                  return (
                    <li key={ref.id}>
                      <button
                        ref={ref.id === currentId ? currentRef : undefined}
                        type="button"
                        className="kx-chapter-list__item"
                        aria-current={ref.id === currentId ? "true" : undefined}
                        aria-label={hasContent ? label : undefined}
                        onClick={() => onSelect(ref)}
                      >
                        {hasContent ? ref.content : label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : refs.length > 0 ? (
              <p className="kx-panel__empty" role="status">
                {copy.noChaptersMatch}
              </p>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

export default ChapterPanel;

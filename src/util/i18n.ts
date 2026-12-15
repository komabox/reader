// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderMessages } from "../settings/types";

/**
 * Default English copy for every {@link ReaderMessages} key.
 *
 * Hosts override individual entries through `ReaderProps.messages`; the
 * reader falls back to these strings for anything they leave out.
 *
 * @example
 * ```tsx
 * <PageImage messages={{ ...DEFAULT_MESSAGES, retry: "Try again" }} pageNumber={1} />
 * ```
 */
export const DEFAULT_MESSAGES: ReaderMessages = {
  readerRegion: "Comic reader",
  pageOf: "Page {page} of {total}",
  loading: "Loading chapter…",
  loadingPage: "Loading page {page}",
  pageFailed: "Page {page} couldn't load",
  pageStalled: "Page {page} is taking too long",
  retry: "Retry",
  prevPage: "Previous page",
  nextPage: "Next page",
  prevChapter: "Previous chapter",
  nextChapter: "Next chapter",
  prevChapterShort: "Prev",
  nextChapterShort: "Next",
  settings: "Settings",
  chapters: "Chapters",
  comments: "Comments",
  searchChapters: "Search chapters",
  sortNewest: "Newest",
  sortOldest: "Oldest",
  noChaptersMatch: "No chapters match your search.",
  home: "Home",
  book: "Book details",
  fullscreen: "Enter fullscreen",
  exitFullscreen: "Exit fullscreen",
  close: "Close",
  endOfChapter: "End of chapter",
  chapterNumber: "Chapter {number}",
  chapterLabel: "Ch. {number}: {name}",
  transferInProgress: "Transfer in progress",
  play: "Play",
  pause: "Pause",
  retryConnection: "Retry connection",
  rotationLockFailed: "Couldn't lock the screen orientation",
  help: "Help",
  shortcuts: "Keyboard shortcuts",
  jumpToPage: "Jump to page {page}",
  emptyChapter: "This chapter has no pages",
};

/**
 * Replace `{name}` placeholders in a message template with the matching value.
 *
 * Placeholders without a corresponding entry in `vars` are left verbatim so a
 * partially supplied host message never renders `undefined`.
 *
 * @example
 * ```ts
 * formatMessage("Page {page} of {total}", { page: 3, total: 10 }); // "Page 3 of 10"
 * formatMessage("Page {page} of {total}", { page: 3 }); // "Page 3 of {total}"
 * ```
 */
export function formatMessage(template: string, vars: Record<string, string | number>): string {
  return template.replaceAll(/\{(\w+)\}/g, (token, name: string) => {
    const value = vars[name];
    return value === undefined ? token : String(value);
  });
}

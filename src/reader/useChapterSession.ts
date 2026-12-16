// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReaderMessages } from "../settings/types";
import type { ChapterRef, ReaderChapter, ReaderError, ReaderSource } from "../types";
import { formatMessage } from "../util/i18n";
import { useChapterList } from "./useChapterList";
import { usePlaceholderPoll } from "./usePlaceholderPoll";

function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error && error.message.length > 0) return error.message;
  return String(error);
}

function chapterLabelFor(
  chapter: ChapterRef,
  messages: Pick<ReaderMessages, "chapterLabel">,
): string {
  if (chapter.name !== undefined && chapter.name.length > 0) {
    if (chapter.number !== undefined && String(chapter.number).length > 0) {
      return formatMessage(messages.chapterLabel, {
        number: String(chapter.number),
        name: chapter.name,
      });
    }
    return chapter.name;
  }
  return chapter.number !== undefined ? String(chapter.number) : chapter.id;
}

/** Options for {@link useChapterSession}. */
export interface UseChapterSessionOptions {
  source: ReaderSource;
  /** Controlled chapter id, when driven by the host. */
  chapterId?: string | undefined;
  /** Initial chapter id for uncontrolled hosts. */
  initialChapterId?: string | undefined;
  /** Placeholder polling interval in milliseconds; defaults to 2500. */
  pollIntervalMs?: number | undefined;
  /** Whether the chapter-list panel is currently open (triggers list fetch). */
  listOpen: boolean;
  messages: Pick<ReaderMessages, "chapterLabel" | "loading">;
  onError?: ((error: ReaderError) => void) | undefined;
  onChapterRequest?: ((ref: ChapterRef, direction: "prev" | "next") => void) | undefined;
}

/** Cohesive chapter lifecycle controller returned by {@link useChapterSession}. */
export interface ChapterSession {
  /** Loaded chapter (may still be a placeholder with `ready === false`). */
  chapter: ReaderChapter | null;
  /** Chapter when ready to read (`ready !== false`), otherwise `null`. */
  readyChapter: ReaderChapter | null;
  /** Ready chapter with at least one page, otherwise `null`. */
  pagesChapter: ReaderChapter | null;
  /** Whether the loaded chapter is a placeholder waiting on transfer. */
  waitingForTransfer: boolean;
  /** Active chapter id (loaded chapter id, falling back to requested id). */
  activeChapterId: string | undefined;
  /** Whether a chapter load is currently in flight. */
  loading: boolean;
  /** Fatal error for the current chapter load, or `null`. */
  error: ReaderError | null;
  /** Display label for the chapter selector (loaded, requested, or loading). */
  label: string;
  /** True while loading a chapter whose target label is not yet known. */
  showSpinner: boolean;
  prevChapter: ChapterRef | null;
  nextChapter: ChapterRef | null;
  list: ChapterRef[];
  listLoading: boolean;
  retry: () => void;
  request: (ref: ChapterRef, direction: "prev" | "next") => void;
  goPrev: () => void;
  goNext: () => void;
  select: (ref: ChapterRef) => void;
}

/**
 * Own the entire chapter lifecycle: abortable loading, retry, placeholder
 * transfer polling, chapter-list fetching, loading-label fallback, and
 * prev/next/select chapter navigation requests.
 */
export function useChapterSession({
  source,
  chapterId: controlledChapterId,
  initialChapterId,
  pollIntervalMs = 2500,
  listOpen,
  messages,
  onError,
  onChapterRequest,
}: UseChapterSessionOptions): ChapterSession {
  const [chapter, setChapter] = useState<ReaderChapter | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ReaderError | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [uncontrolledChapterId] = useState<string | undefined>(initialChapterId);
  const chapterId = controlledChapterId !== undefined ? controlledChapterId : uncontrolledChapterId;

  const sourceRef = useRef(source);
  sourceRef.current = source;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const requestedChapterRef = useRef<ChapterRef | null>(null);

  // reloadToken intentionally re-runs the chapter request for retry.
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    // Drop the previous chapter so placeholder polling and page turns cannot run
    // against stale content while the next request is in flight.
    setChapter(null);

    const request: { chapterId?: string; signal: AbortSignal } = {
      signal: controller.signal,
    };
    if (chapterId !== undefined) request.chapterId = chapterId;

    sourceRef.current
      .loadChapter(request)
      .then((next) => {
        if (controller.signal.aborted) return;
        setChapter(next);
        setLoading(false);
      })
      .catch((error_: unknown) => {
        if (controller.signal.aborted) return;
        const message = errorMessage(error_);
        const readerError: ReaderError = { kind: "chapter", message, cause: error_ };
        setError(readerError);
        setLoading(false);
        onErrorRef.current?.(readerError);
      });

    return () => controller.abort();
  }, [chapterId, reloadToken]);

  const replaceChapter = useCallback((next: ReaderChapter) => {
    setChapter(next);
  }, []);

  usePlaceholderPoll({
    chapter,
    chapterId,
    refreshChapter: source.refreshChapter?.bind(source),
    intervalMs: pollIntervalMs,
    onUpdate: replaceChapter,
  });

  const { list, loading: listLoading } = useChapterList({ source, open: listOpen, chapterId });

  const retry = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const readyChapter = chapter !== null && chapter.ready !== false ? chapter : null;
  const pagesChapter = readyChapter !== null && readyChapter.pages.length > 0 ? readyChapter : null;
  const waitingForTransfer = chapter !== null && chapter.ready === false;
  const activeChapterId = chapter?.id ?? chapterId;
  const prevChapter = chapter?.prev ?? null;
  const nextChapter = chapter?.next ?? null;

  const loadingChapter =
    loading && requestedChapterRef.current?.id === chapterId ? requestedChapterRef.current : null;
  // The selector renders while loading or after a chapter loads; keep the
  // spinner for pending loads whose target label is not known yet.
  const label =
    chapter !== null
      ? chapterLabelFor(chapter, messages)
      : loadingChapter !== null
        ? chapterLabelFor(loadingChapter, messages)
        : messages.loading;
  const showSpinner = chapter === null && loadingChapter === null;

  const request = useCallback(
    (ref: ChapterRef, direction: "prev" | "next") => {
      requestedChapterRef.current = ref;
      onChapterRequest?.(ref, direction);
    },
    [onChapterRequest],
  );

  const goPrev = useCallback(() => {
    if (prevChapter === null) return;
    request(prevChapter, "prev");
  }, [prevChapter, request]);

  const goNext = useCallback(() => {
    if (nextChapter === null) return;
    request(nextChapter, "next");
  }, [nextChapter, request]);

  const select = useCallback(
    (ref: ChapterRef) => {
      // Re-selecting the open chapter is a no-op; issuing a request would
      // reload the chapter and reset the reader to its first page.
      if (ref.id === activeChapterId) return;
      const selectedIndex = list.findIndex((item) => item.id === ref.id);
      const currentIndex = list.findIndex((item) => item.id === activeChapterId);
      // Unknown positions default to forward navigation.
      const direction: "prev" | "next" =
        selectedIndex === -1 || currentIndex === -1 || selectedIndex > currentIndex
          ? "next"
          : "prev";
      request(ref, direction);
    },
    [activeChapterId, list, request],
  );

  return {
    chapter,
    readyChapter,
    pagesChapter,
    waitingForTransfer,
    activeChapterId,
    loading,
    error,
    label,
    showSpinner,
    prevChapter,
    nextChapter,
    list,
    listLoading,
    retry,
    request,
    goPrev,
    goNext,
    select,
  };
}

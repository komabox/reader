// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef, useState } from "react";
import type { ChapterRef, ReaderSource } from "../types";

/** Options for {@link useChapterList}. */
export interface UseChapterListOptions {
  source: ReaderSource;
  /** Whether the chapter-list panel is currently open. */
  open: boolean;
  /** Active or requested chapter id; an open panel refreshes when it changes. */
  chapterId?: string | undefined;
}

/** Chapter-list refs and loading state returned by {@link useChapterList}. */
export interface ChapterList {
  list: ChapterRef[];
  loading: boolean;
}

/**
 * Fetch the source's chapter list while the chapters panel is open, aborting
 * stale requests on close, chapter change, or unmount.
 */
export function useChapterList({ source, open, chapterId }: UseChapterListOptions): ChapterList {
  const [list, setList] = useState<ChapterRef[]>([]);
  const [loading, setLoading] = useState(false);
  const sourceRef = useRef(source);
  sourceRef.current = source;

  // chapterId intentionally refreshes the list while the panel stays open.
  useEffect(() => {
    if (!open) return undefined;
    const currentSource = sourceRef.current;
    const load = currentSource.loadChapterList?.bind(currentSource);
    if (load === undefined) {
      setList([]);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setList([]);
    setLoading(true);
    const settle = (refs: ChapterRef[]) => {
      if (controller.signal.aborted) return;
      setList(refs);
      setLoading(false);
    };

    try {
      load(controller.signal).then(settle, () => settle([]));
    } catch {
      // A synchronously throwing source behaves like an empty list.
      settle([]);
    }

    return () => controller.abort();
  }, [chapterId, open]);

  return { list, loading };
}

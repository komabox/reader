// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "react";
import type { PageSize } from "../layout/spreads";
import type { ReaderPage } from "../types";
import type { PageLoadState } from "./pageState";
import type { PageAssetController } from "./usePageAssets";

function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "AbortError";
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/** Options for {@link usePageImageSource}. */
export interface UsePageImageSourceOptions {
  chapterId: string;
  page: ReaderPage;
  assets: PageAssetController;
}

/** Resolved image state and lifecycle callbacks for a mounted page. */
export interface PageImageSource {
  src: string | null;
  state: PageLoadState;
  onRetry: () => void;
  onLoad: (size: PageSize) => void;
  onError: () => void;
}

/**
 * Own the mounted-page load lifecycle for the shared asset pipeline: resolve
 * the cache-busted URL, reuse cached blobs, retry once after a sibling abort,
 * and report start/loaded/error events back to the controller.
 */
export function usePageImageSource({
  chapterId,
  page,
  assets,
}: UsePageImageSourceOptions): PageImageSource {
  const url = assets.urlFor(page);
  const [src, setSrc] = useState<string | null>(() => assets.peek(url) ?? null);
  const assetsRef = useRef(assets);
  assetsRef.current = assets;
  const chapterIdRef = useRef(chapterId);
  chapterIdRef.current = chapterId;

  useEffect(() => {
    const current = assetsRef.current;
    setSrc(current.peek(url) ?? null);
    current.markStart(page.index);

    const controller = new AbortController();
    let cancelled = false;
    let retried = false;

    const load = () => {
      void assetsRef.current
        .load(url, controller.signal)
        .then((objectUrl) => {
          if (!cancelled) setSrc(objectUrl);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          if (isAbortError(error)) {
            // A sibling effect (StrictMode remount or cache clear) aborted the
            // shared promise; retry once with this effect's live signal.
            if (controller.signal.aborted || retried) return;
            retried = true;
            load();
            return;
          }
          assetsRef.current.markFailed(chapterIdRef.current, page.index);
        });
    };
    load();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [page.index, url]);

  const state: PageLoadState =
    assets.states.get(page.index) ?? (src === null ? "loading" : "loaded");

  const onRetry = useCallback(() => {
    assetsRef.current.retry(page.index);
  }, [page.index]);
  const onLoad = useCallback(
    (size: PageSize) => {
      assetsRef.current.markLoaded(chapterIdRef.current, page.index, size);
    },
    [page.index],
  );
  const onError = useCallback(() => {
    assetsRef.current.markFailed(chapterIdRef.current, page.index);
  }, [page.index]);

  return { src, state, onRetry, onLoad, onError };
}

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef } from "react";

const DEFAULT_MAX_ENTRIES = 24;

function createAbortError(): Error {
  return new DOMException("Blob cache entry was invalidated", "AbortError");
}

/** Options for {@link useBlobCache}. */
export interface UseBlobCacheOptions {
  /** Maximum number of ready object URLs kept alive; least recently used is evicted first. */
  maxEntries?: number;
}

/** Authenticated page blob cache returned by {@link useBlobCache}. */
export interface BlobCache {
  /**
   * Resolve an object URL for `url`, reusing a cached or in-flight result.
   *
   * Concurrent calls for the same URL share one `load`, and a ready entry is
   * promoted to the most recently used position.
   */
  getOrLoad: (url: string, load: (url: string) => Promise<Blob>) => Promise<string>;
  /** Synchronous lookup of a ready object URL, without touching recency. */
  peek: (url: string) => string | undefined;
  /** Revoke every cached object URL and invalidate pending loads, which reject. */
  clear: () => void;
}

/**
 * Cache authenticated page bytes as object URLs for the lifetime of a reader.
 *
 * The host fetches bytes with its own auth and hands this hook a loader, so
 * credentials never appear in an `<img src>`. Ready URLs live in insertion
 * order, letting the least recently used entry be revoked when the cache grows
 * past `maxEntries` (24 by default). Pending loads are deduped per URL and an
 * unmount revokes everything still cached.
 *
 * @example
 * ```tsx
 * const blobCache = useBlobCache({ maxEntries: 12 });
 * const url = await blobCache.getOrLoad(page.src, (src) =>
 *   fetch(src, { headers: { Authorization: token } }).then((res) => res.blob()),
 * );
 * ```
 */
export function useBlobCache(options?: UseBlobCacheOptions): BlobCache {
  const maxEntries = options?.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const urlsRef = useRef<Map<string, string>>(new Map());
  const promisesRef = useRef<Map<string, Promise<string>>>(new Map());
  const generationRef = useRef(0);
  const mountedRef = useRef(true);

  const getOrLoad = useCallback(
    (url: string, load: (url: string) => Promise<Blob>): Promise<string> => {
      const urls = urlsRef.current;
      const promises = promisesRef.current;

      const cached = promises.get(url);
      if (cached !== undefined) {
        // Re-insert to mark the entry as most recently used.
        promises.delete(url);
        promises.set(url, cached);
        const ready = urls.get(url);
        if (ready !== undefined) {
          urls.delete(url);
          urls.set(url, ready);
        }
        return cached;
      }

      const generation = generationRef.current;
      const promise = load(url)
        .then((blob) => {
          // A clear or unmount happened while loading: do not create or return
          // an object URL that no caller can use.
          if (!mountedRef.current || generation !== generationRef.current) {
            throw createAbortError();
          }

          const objectUrl = URL.createObjectURL(blob);
          urls.set(url, objectUrl);
          while (urls.size > maxEntries) {
            const oldest = urls.keys().next();
            if (oldest.done === true) break;
            const evictedUrl = urls.get(oldest.value);
            urls.delete(oldest.value);
            promises.delete(oldest.value);
            if (evictedUrl !== undefined) URL.revokeObjectURL(evictedUrl);
          }
          return objectUrl;
        })
        .catch((error: unknown) => {
          // Let a later attempt retry after a failed load. Only remove this
          // load's entry: clear() may have already dropped it and a retry may
          // have installed a new promise for the same URL.
          if (promises.get(url) === promise) promises.delete(url);
          throw error;
        });

      promises.set(url, promise);
      return promise;
    },
    [maxEntries],
  );

  const peek = useCallback((url: string): string | undefined => urlsRef.current.get(url), []);

  const clear = useCallback(() => {
    generationRef.current += 1;
    const urls = urlsRef.current;
    for (const objectUrl of urls.values()) URL.revokeObjectURL(objectUrl);
    urls.clear();
    promisesRef.current.clear();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clear();
    };
  }, [clear]);

  return { getOrLoad, peek, clear };
}

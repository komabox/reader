// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeChapter, makeSource } from "../test/readerFixtures";
import type { ReaderChapter, ReaderError } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { usePageAssets } from "./usePageAssets";
import type { PageAssetController, UsePageAssetsOptions } from "./usePageAssets";

function mountAssets(initial: UsePageAssetsOptions) {
  let current: PageAssetController | null = null;
  function Probe(props: UsePageAssetsOptions) {
    current = usePageAssets(props);
    return null;
  }
  const view = render(<Probe {...initial} />);
  const get = () => {
    if (current === null) throw new Error("assets not mounted");
    return current;
  };
  return {
    get,
    rerender: (next: UsePageAssetsOptions) => view.rerender(<Probe {...next} />),
    unmount: view.unmount,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("usePageAssets", () => {
  it("deduplicates loads and prefetches and caches object URLs across retries and reads", async () => {
    const fetchPage = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => new Blob(["img"], { type: "image/jpeg" }),
    );
    const chapter = makeChapter();
    const source = makeSource({ fetchPage });
    const harness = mountAssets({ chapter, source, messages: DEFAULT_MESSAGES });

    const page0 = chapter.pages[0];
    if (page0 === undefined) throw new Error("missing page 0");
    const url0 = harness.get().urlFor(page0);
    expect(url0).toBe("/pages/page-1.jpg");

    const controller = new AbortController();
    const [first, second] = await Promise.all([
      harness.get().load(url0, controller.signal),
      harness.get().load(url0, controller.signal),
    ]);
    expect(first).toBe(second);
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(harness.get().peek(url0)).toBe(first);

    // Prefetch skips already-cached page 0 and only fetches page 1 once.
    harness.get().prefetch(chapter.id, chapter.pages.slice(0, 2));
    harness.get().prefetch(chapter.id, chapter.pages.slice(0, 2));
    await act(async () => {});
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(fetchPage.mock.calls[1]?.[0]).toBe("/pages/page-2.jpg");
  });

  it("cache-busts retried pages and records decoded sizes scoped to the active chapter", () => {
    const chapter1 = makeChapter({ id: "c1" });
    const chapter2 = makeChapter({ id: "c2" });
    const source = makeSource();
    const harness = mountAssets({ chapter: chapter1, source, messages: DEFAULT_MESSAGES });

    const page0 = chapter1.pages[0];
    if (page0 === undefined) throw new Error("missing page 0");

    act(() => {
      harness.get().markLoaded("c1", 0, { width: 1200, height: 1800 });
      // Stale chapter callbacks are ignored.
      harness.get().markLoaded("c2", 1, { width: 900, height: 900 });
    });
    expect(harness.get().sizes.get(0)).toEqual({ width: 1200, height: 1800 });
    expect(harness.get().sizes.get(1)).toBeUndefined();

    act(() => {
      harness.get().retry(0);
    });
    expect(harness.get().attempts.get(0)).toBe(1);
    expect(harness.get().urlFor(page0)).toBe("/pages/page-1.jpg?retry=1");

    // Switching chapter resets states, attempts, and active sizes.
    harness.rerender({ chapter: chapter2, source, messages: DEFAULT_MESSAGES });
    expect(harness.get().sizes.size).toBe(0);
    expect(harness.get().attempts.size).toBe(0);
  });

  it("resets chapter-scoped attempts and sizes atomically on chapter switch", () => {
    const chapter1 = makeChapter({ id: "c1" });
    const chapter2 = makeChapter({ id: "c2" });
    const source = makeSource();
    const renders: Array<{ chapterId: string; url: string; sizeCount: number }> = [];
    let current: PageAssetController | null = null;

    function Probe({ chapter }: UsePageAssetsOptions) {
      const assets = usePageAssets({ chapter, source, messages: DEFAULT_MESSAGES });
      current = assets;
      const page0 = chapter?.pages[0];
      if (chapter !== null && page0 !== undefined) {
        renders.push({
          chapterId: chapter.id,
          url: assets.urlFor(page0),
          sizeCount: assets.sizes.size,
        });
      }
      return null;
    }

    const view = render(<Probe chapter={chapter1} source={source} messages={DEFAULT_MESSAGES} />);
    const get = () => {
      if (current === null) throw new Error("assets not mounted");
      return current;
    };
    act(() => {
      get().retry(0);
      get().markLoaded("c1", 0, { width: 100, height: 200 });
    });
    expect(get().attempts.get(0)).toBe(1);
    expect(get().sizes.size).toBe(1);

    renders.length = 0;
    view.rerender(<Probe chapter={chapter2} source={source} messages={DEFAULT_MESSAGES} />);

    expect(renders.length).toBeGreaterThan(0);
    for (const snapshot of renders) {
      expect(snapshot.url).toBe("/pages/page-1.jpg");
      expect(snapshot.sizeCount).toBe(0);
    }
  });

  it("stalls offline failures and automatically retries stalled and errored pages on reconnect", () => {
    let online = false;
    vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
    const onError = vi.fn<(error: ReaderError) => void>();
    const chapter = makeChapter();
    const harness = mountAssets({
      chapter,
      source: makeSource(),
      messages: DEFAULT_MESSAGES,
      onError,
    });

    act(() => {
      harness.get().markStart(0);
      // Stale chapter failure callbacks are ignored.
      harness.get().markFailed("other-chapter", 0);
      harness.get().markFailed(chapter.id, 0);
    });
    expect(harness.get().states.get(0)).toBe("stalled");
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: "page", page: 0 }));

    online = true;
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(harness.get().attempts.get(0)).toBe(1);
    expect(harness.get().states.get(0)).toBe("loading");
  });

  it("stalls pages after watchdogMs and pauses deadlines while the document is hidden", () => {
    vi.useFakeTimers();
    let hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    const chapter: ReaderChapter = makeChapter();
    try {
      const harness = mountAssets({
        chapter,
        source: makeSource(),
        messages: DEFAULT_MESSAGES,
        watchdogMs: 3000,
      });

      act(() => {
        harness.get().markStart(0);
      });
      expect(harness.get().states.get(0)).toBe("loading");

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      hidden = true;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      // Deadline was paused while hidden.
      expect(harness.get().states.get(0)).toBe("loading");

      hidden = false;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(harness.get().states.get(0)).toBe("stalled");
    } finally {
      Reflect.deleteProperty(document, "hidden");
    }
  });
});

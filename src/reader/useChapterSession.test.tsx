// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeChapter, makeSource } from "../test/readerFixtures";
import type { ChapterRef, ReaderChapter, ReaderError } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { useChapterSession } from "./useChapterSession";
import type { ChapterSession, UseChapterSessionOptions } from "./useChapterSession";

function mountSession(initial: UseChapterSessionOptions) {
  let current: ChapterSession | null = null;
  function Probe(props: UseChapterSessionOptions) {
    current = useChapterSession(props);
    return null;
  }
  const view = render(<Probe {...initial} />);
  const get = () => {
    if (current === null) throw new Error("session not mounted");
    return current;
  };
  return {
    get,
    rerender: (next: UseChapterSessionOptions) => view.rerender(<Probe {...next} />),
    unmount: view.unmount,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("useChapterSession", () => {
  it("loads a chapter, surfaces errors, and retries on demand", async () => {
    let fail = true;
    const loadChapter = vi.fn(async () => {
      if (fail) throw new Error("network down");
      return makeChapter({ id: "c1", number: 1, name: "Start" });
    });
    const onError = vi.fn<(error: ReaderError) => void>();
    const source = makeSource({ loadChapter });
    const harness = mountSession({
      source,
      listOpen: false,
      messages: DEFAULT_MESSAGES,
      onError,
    });

    await waitFor(() => expect(harness.get().error?.message).toBe("network down"));
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: "chapter" }));

    fail = false;
    act(() => {
      harness.get().retry();
    });
    await waitFor(() => expect(harness.get().chapter?.id).toBe("c1"));
    expect(harness.get().label).toBe("Ch. 1: Start");
    expect(harness.get().showSpinner).toBe(false);
  });

  it("shows requested chapter label while loading and infers select direction from the chapter list", async () => {
    const refs: ChapterRef[] = [
      { id: "c1", number: 1, name: "One" },
      { id: "c2", number: 2, name: "Two" },
      { id: "c3", number: 3, name: "Three" },
    ];
    let resolveNext: ((chapter: ReaderChapter) => void) | null = null;
    const loadChapter = vi.fn(async ({ chapterId }: { chapterId?: string }) => {
      if (chapterId === "c3") {
        return new Promise<ReaderChapter>((resolve) => {
          resolveNext = resolve;
        });
      }
      return makeChapter({ id: "c2", number: 2, name: "Two" });
    });
    const loadChapterList = vi.fn(async () => refs);
    const onChapterRequest = vi.fn();
    const source = makeSource({ loadChapter, loadChapterList });

    const base: UseChapterSessionOptions = {
      source,
      chapterId: "c2",
      listOpen: true,
      messages: DEFAULT_MESSAGES,
      onChapterRequest,
    };
    const harness = mountSession(base);

    await waitFor(() => expect(harness.get().chapter?.id).toBe("c2"));
    await waitFor(() => expect(harness.get().list).toHaveLength(3));

    // Re-selecting the active chapter is a no-op.
    act(() => {
      harness.get().select(refs[1] as ChapterRef);
    });
    expect(onChapterRequest).not.toHaveBeenCalled();

    // Selecting an earlier chapter requests "prev"; later requests "next".
    act(() => {
      harness.get().select(refs[0] as ChapterRef);
    });
    expect(onChapterRequest).toHaveBeenLastCalledWith(refs[0], "prev");

    act(() => {
      harness.get().select(refs[2] as ChapterRef);
    });
    expect(onChapterRequest).toHaveBeenLastCalledWith(refs[2], "next");

    // Host transitions chapterId to "c3" while pending: selector shows requested label without spinner.
    harness.rerender({ ...base, chapterId: "c3" });
    expect(harness.get().loading).toBe(true);
    expect(harness.get().label).toBe("Ch. 3: Three");
    expect(harness.get().showSpinner).toBe(false);

    act(() => {
      resolveNext?.(makeChapter({ id: "c3", number: 3, name: "Three" }));
    });
    await waitFor(() => expect(harness.get().loading).toBe(false));
  });

  it("polls placeholder chapters until ready", async () => {
    vi.useFakeTimers();
    const placeholder = makeChapter({ id: "c1", ready: false, pages: [] });
    const ready = makeChapter({ id: "c1", ready: true });
    const refreshChapter = vi.fn(async () => ready);
    const source = makeSource({
      loadChapter: vi.fn(async () => placeholder),
      refreshChapter,
    });

    const harness = mountSession({
      source,
      chapterId: "c1",
      pollIntervalMs: 1000,
      listOpen: false,
      messages: DEFAULT_MESSAGES,
    });

    await act(async () => {
      await Promise.resolve();
    });
    expect(harness.get().waitingForTransfer).toBe(true);
    expect(harness.get().pagesChapter).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    expect(refreshChapter).toHaveBeenCalledTimes(1);
    expect(harness.get().waitingForTransfer).toBe(false);
    expect(harness.get().pagesChapter?.id).toBe("c1");
  });
});

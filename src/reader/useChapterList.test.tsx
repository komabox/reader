// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ChapterRef } from "../types";
import { useChapterList } from "./useChapterList";
import type { UseChapterListOptions } from "./useChapterList";

function mountList(initial: UseChapterListOptions) {
  let current: ReturnType<typeof useChapterList> | null = null;
  function Probe(props: UseChapterListOptions) {
    current = useChapterList(props);
    return null;
  }
  const view = render(<Probe {...initial} />);
  return {
    get: () => {
      if (current === null) throw new Error("list not mounted");
      return current;
    },
    rerender: (next: UseChapterListOptions) => view.rerender(<Probe {...next} />),
  };
}

describe("useChapterList", () => {
  it("loads refs only when opened and refreshes when the chapter changes", async () => {
    const c1: ChapterRef = { id: "c1", name: "One" };
    const c2: ChapterRef = { id: "c2", name: "Two" };
    const loadChapterList = vi
      .fn<(signal: AbortSignal) => Promise<ChapterRef[]>>()
      .mockResolvedValueOnce([c1, c2])
      .mockRejectedValueOnce(new Error("down"));
    const source: UseChapterListOptions["source"] = {
      loadChapter: async () => ({ id: "c1", pages: [] }),
      resolvePageUrl: () => "/page.jpg",
      loadChapterList,
    };

    const harness = mountList({ source, open: false, chapterId: "c1" });
    expect(loadChapterList).not.toHaveBeenCalled();

    harness.rerender({ source, open: true, chapterId: "c1" });
    await waitFor(() => expect(harness.get().list).toHaveLength(2));
    expect(harness.get().loading).toBe(false);

    harness.rerender({ source, open: true, chapterId: "c2" });
    await waitFor(() => expect(loadChapterList).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(harness.get().loading).toBe(false));
    expect(harness.get().list).toEqual([]);
  });

  it("clears the list when the source has no list loader", () => {
    const source: UseChapterListOptions["source"] = {
      loadChapter: async () => ({ id: "c1", pages: [] }),
      resolvePageUrl: () => "/page.jpg",
    };
    const harness = mountList({ source, open: true });
    expect(harness.get()).toEqual({ list: [], loading: false });
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PageSize } from "../layout/spreads";
import { makeChapter } from "../test/readerFixtures";
import type { ReaderChapter } from "../types";
import { useReadingPosition } from "./useReadingPosition";
import type { ReadingPosition, UseReadingPositionOptions } from "./useReadingPosition";

function mountPosition(initial: UseReadingPositionOptions) {
  let current: ReadingPosition | null = null;
  function Probe(props: UseReadingPositionOptions) {
    current = useReadingPosition(props);
    return null;
  }
  const view = render(<Probe {...initial} />);
  const get = () => {
    if (current === null) throw new Error("position not mounted");
    return current;
  };
  return {
    get,
    rerender: (next: UseReadingPositionOptions) => view.rerender(<Probe {...next} />),
  };
}

const doubleSettings = { mode: "double", direction: "ltr", offsetDoublePage: false } as const;
const singleSettings = { mode: "single", direction: "ltr", offsetDoublePage: false } as const;
const stripSettings = { mode: "strip", direction: "ltr", offsetDoublePage: false } as const;

describe("useReadingPosition", () => {
  it("keeps spread identity stable across non-regrouping page size measurements", () => {
    const chapter = makeChapter({ id: "c1" });
    const sizes1 = new Map<number, PageSize>([[0, { width: 800, height: 1200 }]]);
    const harness = mountPosition({
      chapter,
      settings: doubleSettings,
      sizes: sizes1,
    });
    const firstSpreads = harness.get().spreads;

    // Reporting another portrait page does not change the landscape set, so
    // spreads keeps referential identity (preventing slide cancellations).
    const sizes2 = new Map<number, PageSize>([
      [0, { width: 800, height: 1200 }],
      [1, { width: 800, height: 1200 }],
    ]);
    harness.rerender({ chapter, settings: doubleSettings, sizes: sizes2 });
    expect(harness.get().spreads).toBe(firstSpreads);

    // Reporting a landscape page regroups spreads.
    const sizes3 = new Map<number, PageSize>([
      [0, { width: 800, height: 1200 }],
      [1, { width: 1600, height: 800 }],
    ]);
    harness.rerender({ chapter, settings: doubleSettings, sizes: sizes3 });
    expect(harness.get().spreads).not.toBe(firstSpreads);
  });

  it("preserves initialPage on first load and resets to 0 on chapter switch or placeholder ready", () => {
    const onPageChange = vi.fn();
    const c1 = makeChapter({ id: "c1" });
    const c2 = makeChapter({ id: "c2" });
    const emptySizes = new Map<number, PageSize>();

    const harness = mountPosition({
      chapter: null,
      initialPage: 2,
      settings: singleSettings,
      sizes: emptySizes,
      onPageChange,
    });

    harness.rerender({
      chapter: c1,
      initialPage: 2,
      settings: singleSettings,
      sizes: emptySizes,
      onPageChange,
    });
    expect(harness.get().page).toBe(2);
    expect(onPageChange).not.toHaveBeenCalled();

    // Switching to another chapter resets uncontrolled page to 0.
    harness.rerender({
      chapter: c2,
      initialPage: 2,
      settings: singleSettings,
      sizes: emptySizes,
      onPageChange,
    });
    expect(harness.get().page).toBe(0);
    expect(onPageChange).toHaveBeenCalledWith(0, c2);

    // Placeholder becoming ready resets uncontrolled page to 0 as well.
    const placeholder: ReaderChapter = makeChapter({ id: "c3", ready: false, pages: [] });
    const ready: ReaderChapter = makeChapter({ id: "c3", ready: true });
    harness.rerender({
      chapter: placeholder,
      settings: singleSettings,
      sizes: emptySizes,
      onPageChange,
    });
    harness.rerender({
      chapter: ready,
      settings: singleSettings,
      sizes: emptySizes,
      onPageChange,
    });
    expect(harness.get().page).toBe(0);
  });

  it("handles end-card virtual step and deduplicates controlled page emissions", () => {
    const onPageChange = vi.fn();
    const chapter = makeChapter({ id: "c1" });
    const emptySizes = new Map<number, PageSize>();

    const harness = mountPosition({
      chapter,
      page: 2,
      settings: singleSettings,
      sizes: emptySizes,
      onPageChange,
    });

    // Controlled forward turn emits once even before the host updates `page`.
    act(() => {
      harness.get().turn("next");
    });
    expect(onPageChange).toHaveBeenCalledTimes(1);
    expect(onPageChange).toHaveBeenLastCalledWith(3, chapter);

    // Host catches up with page={3}: no duplicate emission.
    harness.rerender({
      chapter,
      page: 3,
      settings: singleSettings,
      sizes: emptySizes,
      onPageChange,
    });
    expect(onPageChange).toHaveBeenCalledTimes(1);

    // At the final spread, next opens end card and prev closes it.
    act(() => {
      harness.get().turn("next");
    });
    expect(harness.get().endCardOpen).toBe(true);

    act(() => {
      harness.get().turn("prev");
    });
    expect(harness.get().endCardOpen).toBe(false);
  });

  it("reports strip visible page changes in controlled mode without duplicate emissions", () => {
    const onPageChange = vi.fn();
    const chapter = makeChapter({ id: "c1" });
    const emptySizes = new Map<number, PageSize>();

    const harness = mountPosition({
      chapter,
      page: 0,
      settings: stripSettings,
      sizes: emptySizes,
      onPageChange,
    });

    act(() => {
      harness.get().reportVisiblePage(2);
      harness.get().reportVisiblePage(2);
    });
    expect(onPageChange).toHaveBeenCalledTimes(1);
    expect(onPageChange).toHaveBeenLastCalledWith(2, chapter);

    // Scrolling back to the stale controlled prop still emits once.
    act(() => {
      harness.get().reportVisiblePage(0);
    });
    expect(onPageChange).toHaveBeenCalledTimes(2);
    expect(onPageChange).toHaveBeenLastCalledWith(0, chapter);
  });
});

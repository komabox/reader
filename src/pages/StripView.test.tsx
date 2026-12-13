// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { ReaderSettings } from "../settings/types";
import type { ReaderChapter } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import type { PageLoadState } from "./pageState";
import { StripView } from "./StripView";
import type { StripViewProps } from "./StripView";

interface FakeEntryInit {
  target: Element;
  isIntersecting: boolean;
}

class FakeIntersectionObserver implements IntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];

  readonly root: Element | Document | null;
  readonly rootMargin: string;
  readonly scrollMargin: string;
  readonly thresholds: readonly number[];
  readonly callback: IntersectionObserverCallback;
  readonly targets = new Set<Element>();

  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback;
    this.root = options.root ?? null;
    this.rootMargin = options.rootMargin ?? "0px";
    this.scrollMargin = options.scrollMargin ?? "0px";
    this.thresholds = Array.isArray(options.threshold)
      ? options.threshold
      : [options.threshold ?? 0];
    FakeIntersectionObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.targets.add(target);
  }

  unobserve(target: Element): void {
    this.targets.delete(target);
  }

  disconnect(): void {
    this.targets.clear();
  }

  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  emit(entries: FakeEntryInit[]): void {
    this.callback(
      entries.map(({ target, isIntersecting }) => {
        const rect = target.getBoundingClientRect();
        return {
          target,
          isIntersecting,
          intersectionRatio: isIntersecting ? 1 : 0,
          boundingClientRect: rect,
          intersectionRect: rect,
          rootBounds: null,
          time: 0,
        } as IntersectionObserverEntry;
      }),
      this,
    );
  }
}

function makeChapter(pageCount: number): ReaderChapter {
  return {
    id: "chapter-1",
    pages: Array.from({ length: pageCount }, (_, index) => ({
      index,
      name: `page-${index + 1}.jpg`,
    })),
  };
}

const resolveUrl = (page: { name: string }) => `/pages/${page.name}`;

type FetchPageMock = ReturnType<
  typeof vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>
>;

function pendingFetch(): FetchPageMock {
  return vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
    () => new Promise<Blob>(() => {}),
  );
}

const baseSettings: ReaderSettings = defaultSettingsFor("desktop");

function createScrollRef(): StripViewProps["scrollRef"] {
  return { current: null };
}

function makeProps(overrides: Partial<StripViewProps> = {}): StripViewProps {
  const chapter = overrides.chapter ?? makeChapter(6);
  return {
    chapter,
    pages: chapter.pages,
    settings: baseSettings,
    messages: DEFAULT_MESSAGES,
    pageStates: new Map<number, PageLoadState>(),
    attempts: new Map<number, number>(),
    onVisiblePage: vi.fn(),
    onPageLoad: vi.fn(),
    onPageError: vi.fn(),
    onPageRetry: vi.fn(),
    resolveUrl,
    fetchPage: pendingFetch(),
    scrollRef: createScrollRef(),
    pointerHandlers: {
      onPointerDown: vi.fn(),
      onPointerMove: vi.fn(),
      onPointerUp: vi.fn(),
      onPointerCancel: vi.fn(),
      onClick: vi.fn(),
    },
    ...overrides,
  };
}

function renderStrip(overrides: Partial<StripViewProps> = {}) {
  const props = makeProps(overrides);
  return { ...render(<StripView {...props} />), props };
}

function observerWithMargin(margin: string): FakeIntersectionObserver {
  const observer = FakeIntersectionObserver.instances.find(
    (candidate) => candidate.rootMargin === margin,
  );
  if (observer === undefined) throw new Error(`no observer with rootMargin ${margin}`);
  return observer;
}

function stripPage(container: HTMLElement, index: number): Element {
  const page = container.querySelector(`.kx-strip-page[data-page="${index + 1}"]`);
  if (page === null) throw new Error(`strip page ${index} not rendered`);
  return page;
}

function emitIntersections(
  observer: FakeIntersectionObserver,
  container: HTMLElement,
  indices: number[],
  isIntersecting = true,
): void {
  act(() => {
    observer.emit(
      indices.map((index) => ({
        target: stripPage(container, index),
        isIntersecting,
      })),
    );
  });
}

beforeEach(() => {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
});

describe("StripView", () => {
  it("renders a reserved container for every page", () => {
    const chapter = makeChapter(5);
    const first = chapter.pages[0];
    if (first !== undefined) {
      first.width = 1200;
      first.height = 1800;
    }
    const { container } = renderStrip({ chapter });

    const pages = Array.from(container.querySelectorAll<HTMLElement>(".kx-strip-page"));
    expect(pages.map((page) => page.dataset.page)).toEqual(["1", "2", "3", "4", "5"]);
    expect(pages[0]?.style.aspectRatio).toBe("1200 / 1800");
    expect(pages[1]?.style.aspectRatio).toBe("2 / 3");
    // Nothing is mounted until the load observer reports it near the viewport.
    expect(container.querySelectorAll(".kx-strip-page .kx-page")).toHaveLength(0);
  });

  it("re-reserves a mounted page with its real aspect once the image loads", async () => {
    const fetchPage = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => new Blob(["page"], { type: "image/png" }),
    );
    const { container } = renderStrip({ fetchPage });

    expect(stripPage(container, 0)).toHaveStyle({ aspectRatio: "2 / 3" });

    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);
    const img = await screen.findByAltText("page-1.jpg");
    Object.defineProperty(img, "naturalWidth", { configurable: true, value: 3450 });
    Object.defineProperty(img, "naturalHeight", { configurable: true, value: 4913 });

    fireEvent.load(img);

    // The Komabox API has no intrinsic dimensions, so the 2:3 box is only a
    // placeholder; the loaded image's real aspect must replace it.
    await waitFor(() =>
      expect(stripPage(container, 0)).toHaveStyle({ aspectRatio: "3450 / 4913" }),
    );
  });

  it("requests blobs only for pages inside the 2500px load margin", async () => {
    const fetchPage = pendingFetch();
    const { container } = renderStrip({ fetchPage });

    expect(fetchPage).not.toHaveBeenCalled();

    emitIntersections(observerWithMargin("2500px 0px"), container, [2, 3]);

    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
    const urls = fetchPage.mock.calls.map(([url]) => url);
    expect(urls).toEqual(["/pages/page-3.jpg", "/pages/page-4.jpg"]);
    expect(urls).not.toContain("/pages/page-2.jpg");
    expect(container.querySelectorAll(".kx-strip-page .kx-page")).toHaveLength(2);

    // Leaving the retain margin unrenders the image but keeps the reserved box.
    emitIntersections(observerWithMargin("6000px 0px"), container, [2], false);

    await waitFor(() =>
      expect(container.querySelectorAll(".kx-strip-page .kx-page")).toHaveLength(1),
    );
    expect(container.querySelector('.kx-strip-page[data-page="3"]')).not.toBeNull();
  });

  it("applies gap and strip width as CSS variables", () => {
    const settings: ReaderSettings = {
      ...baseSettings,
      gap: 12,
      stripWidth: 85,
      scrollStyle: "instant",
    };
    const { container } = renderStrip({ settings });

    const strip = container.querySelector<HTMLElement>(".kx-strip");
    expect(strip).not.toBeNull();
    if (strip === null) return;
    expect(strip.style.getPropertyValue("--kx-gap")).toBe("12px");
    expect(strip.style.getPropertyValue("--kx-strip-width")).toBe("85%");
    expect(strip).toHaveAttribute("data-scroll-style", "instant");
  });

  it("reports the topmost page actually in view, not one in the prefetch band", () => {
    const onVisiblePage = vi.fn();
    const { container } = renderStrip({ onVisiblePage });
    const viewport = observerWithMargin("0px");
    const load = observerWithMargin("2500px 0px");

    emitIntersections(viewport, container, [3, 4]);
    expect(onVisiblePage).toHaveBeenLastCalledWith(3);

    // Page 1 is inside the 2500px prefetch margin but above the viewport, so it
    // must not become the reported reading page.
    emitIntersections(load, container, [1]);
    expect(onVisiblePage).toHaveBeenCalledTimes(1);
    expect(onVisiblePage).not.toHaveBeenCalledWith(1);

    emitIntersections(viewport, container, [3], false);
    expect(onVisiblePage).toHaveBeenLastCalledWith(4);
    expect(onVisiblePage.mock.calls).toEqual([[3], [4]]);
  });

  it("caps original-fit boxes by the known intrinsic width", () => {
    const chapter = makeChapter(3);
    const first = chapter.pages[0];
    if (first !== undefined) {
      first.width = 400;
      first.height = 600;
    }
    const settings: ReaderSettings = { ...baseSettings, stripImageSize: "original" };
    const { container } = renderStrip({ chapter, settings });

    const original = container.querySelector<HTMLElement>('.kx-strip-page[data-page="1"]');
    const unknown = container.querySelector<HTMLElement>('.kx-strip-page[data-page="2"]');
    expect(original?.style.width).toBe("400px");
    expect(original?.style.aspectRatio).toBe("400 / 600");
    // Dimension-less pages keep a reserved fallback instead of collapsing.
    expect(unknown?.style.width).toBe("var(--kx-strip-width)");
  });

  it("leaves fit-height width to the height/aspect CSS with no forced inline width", () => {
    const chapter = makeChapter(3);
    const first = chapter.pages[0];
    if (first !== undefined) {
      first.width = 800;
      first.height = 1200;
    }
    const settings: ReaderSettings = { ...baseSettings, stripImageSize: "fit-height" };
    const { container } = renderStrip({ chapter, settings });

    const page = container.querySelector<HTMLElement>('.kx-strip-page[data-page="1"]');
    expect(page).toHaveAttribute("data-fit", "fit-height");
    expect(page?.style.width).toBe("");
    expect(page?.style.aspectRatio).toBe("800 / 1200");
  });

  it("keeps mounted pages when the same chapter grows", async () => {
    const chapter = makeChapter(3);
    const props = makeProps({ chapter });
    const { container, rerender } = render(<StripView {...props} />);

    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);
    await waitFor(() =>
      expect(container.querySelectorAll(".kx-strip-page .kx-page")).toHaveLength(1),
    );

    const grown = makeChapter(4);
    rerender(<StripView {...props} chapter={grown} pages={grown.pages} />);

    await waitFor(() => expect(container.querySelectorAll(".kx-strip-page")).toHaveLength(4));
    expect(container.querySelectorAll(".kx-strip-page .kx-page")).toHaveLength(1);
  });

  it("renders a retry button for an errored page and calls onPageRetry", async () => {
    const onPageRetry = vi.fn();
    const pageStates = new Map<number, PageLoadState>([[0, "error"]]);
    const { container } = renderStrip({ pageStates, onPageRetry });

    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);

    const retry = await screen.findByRole("button", { name: "Retry" });
    await userEvent.click(retry);
    expect(onPageRetry).toHaveBeenCalledWith(0);
  });

  it("reports page starts when a page begins fetching", async () => {
    const onPageStart = vi.fn();
    const { container } = renderStrip({ onPageStart });

    expect(onPageStart).not.toHaveBeenCalled();

    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);

    await waitFor(() => expect(onPageStart).toHaveBeenCalledWith(0));
  });

  it("forwards reader pointer handlers to the strip container", () => {
    const pointerHandlers = {
      onPointerDown: vi.fn(),
      onPointerMove: vi.fn(),
      onPointerUp: vi.fn(),
      onPointerCancel: vi.fn(),
      onClick: vi.fn(),
    };
    const { container } = renderStrip({ pointerHandlers });
    const strip = container.querySelector(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");

    fireEvent.pointerDown(strip, { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    fireEvent.pointerMove(strip, { pointerId: 1, clientX: 100, clientY: 120 });
    fireEvent.pointerUp(strip, { pointerId: 1, clientX: 100, clientY: 120, button: 0 });
    fireEvent.pointerCancel(strip, { pointerId: 1 });
    fireEvent.click(strip, { clientX: 100, detail: 1 });

    expect(pointerHandlers.onPointerDown).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onPointerMove).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onPointerUp).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onPointerCancel).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onClick).toHaveBeenCalledTimes(1);
  });

  it("cache-busts retried pages", async () => {
    const fetchPage = pendingFetch();
    const attempts = new Map<number, number>([[0, 2]]);
    const { container } = renderStrip({ fetchPage, attempts });

    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);

    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
    expect(fetchPage.mock.calls[0]?.[0]).toBe("/pages/page-1.jpg?retry=2");
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { AutoScrollSettings, ReaderSettings } from "../settings/types";
import {
  findObserver,
  makeChapterWithPages,
  makePageAssets,
  makeSource,
  mockRect,
  pendingPageFetch,
  tap,
  useTestIntersectionObserver,
} from "../test/readerFixtures";
import type { TestPageAssetsOptions, TestIntersectionObserver } from "../test/readerFixtures";
import type { ReaderChapter } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import type { PageLoadState } from "./pageState";
import { StripView } from "./StripView";
import type { StripViewHandle, StripViewProps } from "./StripView";
import { usePageAssets } from "./usePageAssets";

const baseSettings: ReaderSettings = { ...defaultSettingsFor("desktop"), mode: "strip" };

function stripSettings(auto: Partial<AutoScrollSettings> = {}): ReaderSettings {
  return { ...baseSettings, autoScroll: { ...baseSettings.autoScroll, ...auto } };
}

type StripTestOverrides = Partial<StripViewProps> &
  Pick<
    TestPageAssetsOptions,
    "fetchPage" | "onPageLoad" | "onPageError" | "onPageRetry" | "onPageStart"
  > & {
    pageStates?: Map<number, PageLoadState>;
    attempts?: Map<number, number>;
  };

function makeProps(overrides: StripTestOverrides = {}): StripViewProps {
  const {
    fetchPage,
    pageStates,
    attempts,
    onPageLoad,
    onPageError,
    onPageRetry,
    onPageStart,
    assets: customAssets,
    ...rest
  } = overrides;
  const chapter = rest.chapter ?? makeChapterWithPages(6);
  return {
    chapter,
    page: 0,
    settings: baseSettings,
    messages: DEFAULT_MESSAGES,
    assets:
      customAssets ??
      makePageAssets({
        fetchPage: fetchPage ?? pendingPageFetch(),
        states: pageStates,
        attempts,
        onPageLoad,
        onPageError,
        onPageRetry,
        onPageStart,
      }),
    onVisiblePage: vi.fn(),
    ...rest,
  };
}

function renderStrip(overrides: StripTestOverrides = {}) {
  const props = makeProps(overrides);
  return { ...render(<StripView {...props} />), props };
}

function StripWithRealAssets({
  chapter,
  fetchPage,
}: {
  chapter: ReaderChapter;
  fetchPage: (url: string, init: { signal: AbortSignal }) => Promise<Blob>;
}) {
  const assets = usePageAssets({
    chapter,
    source: makeSource({ fetchPage }),
    messages: DEFAULT_MESSAGES,
  });
  return (
    <StripView
      chapter={chapter}
      page={0}
      settings={baseSettings}
      messages={DEFAULT_MESSAGES}
      assets={assets}
      onVisiblePage={vi.fn()}
    />
  );
}

function observerWithMargin(margin: string): TestIntersectionObserver {
  return findObserver(margin);
}

function stripPage(container: HTMLElement, index: number): Element {
  const page = container.querySelector(`.kx-strip-page[data-page="${index + 1}"]`);
  if (page === null) throw new Error(`strip page ${index} not rendered`);
  return page;
}

function emitIntersections(
  observer: TestIntersectionObserver,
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
  useTestIntersectionObserver();
});

afterEach(() => {
  Reflect.deleteProperty(document, "hidden");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("StripView", () => {
  it("renders a reserved container for every page", () => {
    const chapter = makeChapterWithPages(5);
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
    const { container } = render(
      <StripWithRealAssets chapter={makeChapterWithPages(6)} fetchPage={fetchPage} />,
    );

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
    const fetchPage = pendingPageFetch();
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
    const viewport = observerWithMargin("-1px 0px 0px 0px");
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
    const chapter = makeChapterWithPages(3);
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
    const chapter = makeChapterWithPages(3);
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
    const chapter = makeChapterWithPages(3);
    const props = makeProps({ chapter });
    const { container, rerender } = render(<StripView {...props} />);

    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);
    await waitFor(() =>
      expect(container.querySelectorAll(".kx-strip-page .kx-page")).toHaveLength(1),
    );

    const grown = makeChapterWithPages(4);
    rerender(<StripView {...props} chapter={grown} />);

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

  it("toggles chrome on a middle-third double tap, ignoring edges, drags and buttons", async () => {
    const onToggleChrome = vi.fn();
    const pageStates = new Map<number, PageLoadState>([[0, "error"]]);
    const { container } = renderStrip({ onToggleChrome, pageStates });
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    mockRect(strip, 900, 600);

    // Edge double-taps do nothing.
    tap(strip, 100, 1);
    tap(strip, 100, 2);
    tap(strip, 820, 3);
    tap(strip, 820, 4);
    expect(onToggleChrome).not.toHaveBeenCalled();

    // A vertical drag breaks a middle double-tap sequence.
    tap(strip, 450, 5);
    fireEvent.pointerDown(strip, { pointerId: 6, clientX: 450, clientY: 100, button: 0 });
    fireEvent.pointerUp(strip, { pointerId: 6, clientX: 450, clientY: 140, button: 0 });
    fireEvent.click(strip, { clientX: 450, detail: 1 });
    tap(strip, 450, 7);
    expect(onToggleChrome).not.toHaveBeenCalled();

    // Two clean middle taps toggle chrome.
    tap(strip, 450, 8);
    expect(onToggleChrome).toHaveBeenCalledTimes(1);

    // Clicking a button inside the strip never triggers chrome toggle.
    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);
    const retry = await screen.findByRole("button", { name: "Retry" });
    fireEvent.click(retry, { clientX: 450, detail: 1 });
    fireEvent.click(retry, { clientX: 450, detail: 1 });
    expect(onToggleChrome).toHaveBeenCalledTimes(1);
  });

  it("exposes imperative scrollStep, jumpEdge and scrollToPage controls", () => {
    const ref = createRef<StripViewHandle>();
    const settings: ReaderSettings = {
      ...baseSettings,
      scrollStyle: "smooth",
      scrollStep: { unit: "pixels", percent: 80, pixels: 250 },
    };
    const { container, rerender } = render(<StripView {...makeProps({ ref, settings })} />);
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");

    Object.defineProperty(strip, "clientHeight", { configurable: true, value: 600 });
    Object.defineProperty(strip, "scrollHeight", { configurable: true, value: 2400 });
    Object.defineProperty(strip, "scrollTop", { configurable: true, writable: true, value: 100 });
    const scrollTo = vi.fn();
    strip.scrollTo = scrollTo;

    ref.current?.scrollStep("down", false);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 350, behavior: "smooth" });

    // Held keys snap instead of smoothing.
    ref.current?.scrollStep("up", true);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: -150, behavior: "auto" });

    ref.current?.jumpEdge("end");
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 2400, behavior: "smooth" });

    // Reduced motion disables smooth programmatic scrolls.
    rerender(<StripView {...makeProps({ ref, settings, prefersReducedMotion: true })} />);
    ref.current?.jumpEdge("start");
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: "auto" });

    // scrollToPage snaps immediately with scrollBehavior forced to auto.
    const target = stripPage(container, 3) as HTMLElement;
    let duringBehavior = "";
    const scrollIntoView = vi.fn(() => {
      duringBehavior = strip.style.scrollBehavior;
    });
    target.scrollIntoView = scrollIntoView;
    strip.style.scrollBehavior = "smooth";

    ref.current?.scrollToPage(3);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "instant", block: "start" });
    expect(duringBehavior).toBe("auto");
    expect(strip.style.scrollBehavior).toBe("smooth");
  });

  it("drives continuous and stepped strip auto-scroll, pausing when hidden and stopping at the bottom", () => {
    let hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    });
    const frames = new Map<number, FrameRequestCallback>();
    let nextId = 1;
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextId++;
        frames.set(id, cb);
        return id;
      }),
    );
    vi.stubGlobal(
      "cancelAnimationFrame",
      vi.fn((id: number) => {
        frames.delete(id);
      }),
    );

    const runFrame = (timestamp: number) => {
      const pending = [...frames.values()];
      frames.clear();
      act(() => {
        for (const cb of pending) cb(timestamp);
      });
    };

    const onAutoStop = vi.fn();
    const contSettings = stripSettings({ style: "continuous", speed: 100 });
    const { container, rerender } = render(
      <StripView {...makeProps({ settings: contSettings, autoPlaying: false, onAutoStop })} />,
    );
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    Object.defineProperty(strip, "scrollHeight", { configurable: true, value: 400 });
    Object.defineProperty(strip, "clientHeight", { configurable: true, value: 100 });
    strip.scrollTop = 0;

    // Start continuous auto-scroll.
    rerender(
      <StripView {...makeProps({ settings: contSettings, autoPlaying: true, onAutoStop })} />,
    );
    runFrame(0);
    runFrame(1000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    // Pause while hidden and resume without a burst.
    hidden = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    runFrame(2000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    hidden = false;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    runFrame(3000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    runFrame(5000);
    expect(strip.scrollTop).toBeCloseTo(300, 5);
    expect(onAutoStop).toHaveBeenCalledTimes(1);

    // Stepped auto-scroll: advances by scrollStepPercent and stops at bottom.
    onAutoStop.mockClear();
    strip.scrollTop = 0;
    const stepCfg = stripSettings({
      style: "step",
      stepUnit: "scroll",
      scrollStepPercent: 50,
      interval: 1,
    });
    rerender(<StripView {...makeProps({ settings: stepCfg, autoPlaying: true, onAutoStop })} />);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(strip.scrollTop).toBeCloseTo(50, 5);
    expect(onAutoStop).not.toHaveBeenCalled();

    // Hidden ticks are skipped.
    hidden = true;
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(strip.scrollTop).toBeCloseTo(50, 5);

    hidden = false;
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(strip.scrollTop).toBeCloseTo(300, 5);
    expect(onAutoStop).toHaveBeenCalledTimes(1);
  });

  it("keeps an active continuous auto-scroll clock running when unrelated settings change", () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
    });
    const frames = new Map<number, FrameRequestCallback>();
    let nextId = 1;
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextId++;
        frames.set(id, cb);
        return id;
      }),
    );
    vi.stubGlobal(
      "cancelAnimationFrame",
      vi.fn((id: number) => {
        frames.delete(id);
      }),
    );
    const runFrame = (timestamp: number) => {
      const pending = [...frames.values()];
      frames.clear();
      act(() => {
        for (const cb of pending) cb(timestamp);
      });
    };

    const settings = stripSettings({ style: "continuous", speed: 100 });
    const { container, rerender } = render(
      <StripView {...makeProps({ settings, autoPlaying: true })} />,
    );
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    Object.defineProperty(strip, "scrollHeight", { configurable: true, value: 400 });
    Object.defineProperty(strip, "clientHeight", { configurable: true, value: 100 });
    strip.scrollTop = 0;

    runFrame(0);
    runFrame(1000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    // Changing a stepped-only setting must not cancel the live rAF loop or
    // discard the accumulated frame clock.
    const changed = stripSettings({ style: "continuous", speed: 100, scrollStepPercent: 20 });
    rerender(<StripView {...makeProps({ settings: changed, autoPlaying: true })} />);
    runFrame(2000);
    expect(strip.scrollTop).toBeCloseTo(200, 5);
  });

  it("keeps a stepped auto-scroll timer running when unrelated settings change", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    const settings = stripSettings({
      style: "step",
      stepUnit: "scroll",
      scrollStepPercent: 50,
      interval: 4,
      speed: 100,
    });
    const { container, rerender } = render(
      <StripView {...makeProps({ settings, autoPlaying: true })} />,
    );
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    Object.defineProperty(strip, "scrollHeight", { configurable: true, value: 400 });
    Object.defineProperty(strip, "clientHeight", { configurable: true, value: 100 });
    strip.scrollTop = 0;

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(strip.scrollTop).toBe(0);

    // Changing speed (continuous-only) must not restart the pending step timer.
    const changed = stripSettings({
      style: "step",
      stepUnit: "scroll",
      scrollStepPercent: 50,
      interval: 4,
      speed: 200,
    });
    rerender(<StripView {...makeProps({ settings: changed, autoPlaying: true })} />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(strip.scrollTop).toBeCloseTo(50, 5);

    // Lowering the step interval itself reschedules immediately instead of waiting for the old delay.
    const faster = stripSettings({
      style: "step",
      stepUnit: "scroll",
      scrollStepPercent: 50,
      interval: 1,
      speed: 200,
    });
    rerender(<StripView {...makeProps({ settings: faster, autoPlaying: true })} />);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(strip.scrollTop).toBeCloseTo(100, 5);
  });

  it("cache-busts retried pages", async () => {
    const fetchPage = pendingPageFetch();
    const attempts = new Map<number, number>([[0, 2]]);
    const { container } = renderStrip({ fetchPage, attempts });

    emitIntersections(observerWithMargin("2500px 0px"), container, [0]);

    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
    expect(fetchPage.mock.calls[0]?.[0]).toBe("/pages/page-1.jpg?retry=2");
  });
});

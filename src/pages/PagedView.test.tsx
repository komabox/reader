// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { buildSpreads } from "../layout/spreads";
import { defaultSettingsFor } from "../settings/defaults";
import type { ReaderSettings } from "../settings/types";
import type { ReaderChapter } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { PagedView } from "./PagedView";
import type { PagedViewProps } from "./PagedView";
import type { PageLoadState } from "./pageState";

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

function pendingFetch(): PagedViewProps["fetchPage"] {
  return vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
    () => new Promise<Blob>(() => {}),
  );
}

const baseSettings: ReaderSettings = defaultSettingsFor("desktop");

function makeProps(overrides: Partial<PagedViewProps> = {}): PagedViewProps {
  const chapter = overrides.chapter ?? makeChapter(4);
  const settings = overrides.settings ?? baseSettings;
  const spreads =
    overrides.spreads ??
    buildSpreads({
      pageCount: chapter.pages.length,
      mode: "double",
      direction: settings.direction,
      offsetDoublePage: false,
    });

  return {
    chapter,
    spreads,
    spreadIndex: 0,
    settings,
    messages: DEFAULT_MESSAGES,
    mountWindow: 2,
    pageStates: new Map<number, PageLoadState>(),
    attempts: new Map<number, number>(),
    onPageLoad: vi.fn(),
    onPageError: vi.fn(),
    onPageRetry: vi.fn(),
    resolveUrl,
    fetchPage: pendingFetch(),
    onSwipe: vi.fn(),
    animateTurns: true,
    onTapZone: vi.fn(),
    ...overrides,
  };
}

function getStage(container: HTMLElement): HTMLElement {
  const stage = container.querySelector<HTMLElement>(".kx-paged");
  if (stage === null) throw new Error("paged stage not rendered");
  return stage;
}

function spreadIndices(container: HTMLElement): (string | undefined)[] {
  return Array.from(container.querySelectorAll<HTMLElement>(".kx-spread")).map(
    (spread) => spread.dataset.spread,
  );
}

function mockRect(element: Element, width: number, height: number): void {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  });
}

describe("PagedView", () => {
  it("mounts only spreads within the window around the current one", () => {
    const chapter = makeChapter(8);
    const spreads = buildSpreads({
      pageCount: 8,
      mode: "single",
      direction: "ltr",
      offsetDoublePage: false,
    });
    const { container } = render(
      <PagedView {...makeProps({ chapter, spreads, spreadIndex: 4, mountWindow: 2 })} />,
    );

    const rendered = Array.from(container.querySelectorAll<HTMLElement>(".kx-spread")).map(
      (spread) => spread.dataset.spread,
    );
    expect(rendered).toEqual(["2", "3", "4", "5", "6"]);
    expect(container.querySelector('[data-spread="1"]')).toBeNull();
    expect(container.querySelector('[data-spread="7"]')).toBeNull();

    const active = container.querySelector<HTMLElement>('[data-spread="4"]');
    expect(active).toHaveAttribute("data-active", "true");
    expect(active).toHaveAttribute("aria-hidden", "false");
    expect(container.querySelector('[data-spread="3"]')).toHaveAttribute("data-active", "false");
    expect(container.querySelector('[data-spread="3"]')).toHaveAttribute("aria-hidden", "true");
  });

  it("uses the already-reversed rtl spread order", () => {
    const chapter = makeChapter(4);
    const settings = { ...baseSettings, direction: "rtl" as const };
    const spreads = buildSpreads({
      pageCount: 4,
      mode: "double",
      direction: "rtl",
      offsetDoublePage: false,
    });
    const { container } = render(<PagedView {...makeProps({ chapter, spreads, settings })} />);

    const firstSpread = container.querySelector('[data-spread="0"]');
    const pageNumbers = Array.from(firstSpread?.querySelectorAll(".kx-page") ?? []).map((page) =>
      page.getAttribute("data-page"),
    );
    // Spread pages are 0-based, so [1, 0] renders the page at index 1 first
    // (data-page "2") then the page at index 0. Matching the supplied spread
    // order exactly proves the already-reversed RTL order is not reversed twice.
    expect(pageNumbers).toEqual(["2", "1"]);
  });

  it("numbers pages from one", () => {
    const { container } = render(<PagedView {...makeProps()} />);
    const pages = Array.from(
      container.querySelector('[data-spread="0"]')?.querySelectorAll(".kx-page") ?? [],
    ).map((page) => page.getAttribute("data-page"));
    expect(pages).toEqual(["1", "2"]);
  });

  it("renders a resolved blob and reports onPageLoad when the image loads", async () => {
    const onPageLoad = vi.fn();
    const fetchPage = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => new Blob(["page"], { type: "image/jpeg" }),
    );
    render(<PagedView {...makeProps({ fetchPage, onPageLoad })} />);

    const img = await screen.findByAltText("page-1.jpg");
    expect(img).toBeInTheDocument();

    fireEvent.load(img);
    expect(onPageLoad).toHaveBeenCalledWith(0);
  });

  it("reports the decoded intrinsic size of each page", async () => {
    const onSize = vi.fn();
    const fetchPage = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => new Blob(["page"], { type: "image/jpeg" }),
    );
    render(<PagedView {...makeProps({ fetchPage, onSize })} />);

    const img = await screen.findByAltText("page-1.jpg");
    Object.defineProperty(img, "naturalWidth", { configurable: true, value: 1600 });
    Object.defineProperty(img, "naturalHeight", { configurable: true, value: 800 });
    fireEvent.load(img);

    expect(onSize).toHaveBeenCalledWith("chapter-1", 0, { width: 1600, height: 800 });
  });

  it("sizes each page box from its own metadata or measured aspect ratio", () => {
    const chapter: ReaderChapter = {
      id: "chapter-1",
      pages: [
        { index: 0, name: "page-1.jpg", width: 800, height: 1600 },
        { index: 1, name: "page-2.jpg" },
      ],
    };
    const sizes = new Map([[1, { width: 1600, height: 800 }]]);
    const { container } = render(
      <PagedView
        {...makeProps({
          chapter,
          spreads: [{ pages: [0, 1] }],
          sizes,
        })}
      />,
    );

    const pages = container.querySelectorAll<HTMLElement>('[data-spread="0"] .kx-page');
    expect(pages[0]?.style.aspectRatio).toBe("800/1600");
    expect(pages[1]?.style.aspectRatio).toBe("1600/800");
  });

  it("reports page starts for mounted pages and on attempt changes", async () => {
    const onPageStart = vi.fn();
    const props = makeProps({ onPageStart, fetchPage: pendingFetch(), mountWindow: 0 });
    const { rerender } = render(<PagedView {...props} />);

    await waitFor(() => expect(onPageStart).toHaveBeenCalledWith(0));
    onPageStart.mockClear();

    rerender(<PagedView {...props} attempts={new Map([[0, 1]])} />);

    await waitFor(() => expect(onPageStart).toHaveBeenCalledWith(0));
  });

  it("clamps the mount window at the first and last spread", () => {
    const chapter = makeChapter(8);
    const spreads = buildSpreads({
      pageCount: 8,
      mode: "single",
      direction: "ltr",
      offsetDoublePage: false,
    });
    const props = makeProps({ chapter, spreads, spreadIndex: 0, mountWindow: 2 });
    const { container, rerender } = render(<PagedView {...props} />);

    expect(spreadIndices(container)).toEqual(["0", "1", "2"]);

    rerender(<PagedView {...props} spreadIndex={7} />);
    expect(spreadIndices(container)).toEqual(["5", "6", "7"]);
  });

  it("renders a retry button for an errored page and calls onPageRetry", async () => {
    const onPageRetry = vi.fn();
    const pageStates = new Map<number, PageLoadState>([[0, "error"]]);
    render(<PagedView {...makeProps({ pageStates, onPageRetry })} />);

    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toBeInTheDocument();

    await userEvent.click(retry);
    expect(onPageRetry).toHaveBeenCalledWith(0);
  });

  it("reports tap zones relative to the stage", () => {
    vi.useFakeTimers();
    try {
      const onTapZone = vi.fn();
      const { container } = render(<PagedView {...makeProps({ onTapZone })} />);
      const stage = getStage(container);
      mockRect(stage, 900, 600);

      fireEvent.click(stage, { clientX: 90, detail: 1 });
      fireEvent.click(stage, { clientX: 450, detail: 1 });
      fireEvent.click(stage, { clientX: 810, detail: 1 });
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(onTapZone).toHaveBeenCalledWith("left", 1);
      expect(onTapZone).toHaveBeenCalledWith("middle", 1);
      expect(onTapZone).toHaveBeenCalledWith("right", 1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns to the next page on a leftward swipe in ltr", () => {
    const onSwipe = vi.fn();
    const { container } = render(<PagedView {...makeProps({ onSwipe })} />);
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 100, button: 0 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 200, clientY: 102, button: 0 });

    expect(onSwipe).toHaveBeenCalledWith("next");
  });

  it("previews a drag on the current and next spreads", () => {
    const { container } = render(<PagedView {...makeProps({ spreadIndex: 0 })} />);
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 280, clientY: 102 });

    expect(stage).toHaveAttribute("data-drag", "next");
    expect(stage.style.getPropertyValue("--kx-drag-current")).toBe("-120px");
    expect(stage.style.getPropertyValue("--kx-drag-neighbor")).toBe("780px");
    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-neighbor", "next");
  });

  it("hands drag progress to the slide on release", () => {
    const onSwipe = vi.fn();
    const props = makeProps({ onSwipe, spreadIndex: 0 });
    const { container, rerender } = render(<PagedView {...props} />);
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 220, clientY: 102 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 220, clientY: 102, button: 0 });

    expect(onSwipe).toHaveBeenCalledWith("next");

    rerender(<PagedView {...props} spreadIndex={1} />);

    expect(stage.style.getPropertyValue("--kx-turn-start")).toBe(String(180 / 900));
    expect(container.querySelector('[data-spread="0"]')).toHaveAttribute(
      "data-transition",
      "out-next",
    );
  });

  it("snaps back a short drag without turning", () => {
    vi.useFakeTimers();
    try {
      const onSwipe = vi.fn();
      const { container } = render(<PagedView {...makeProps({ onSwipe })} />);
      const stage = getStage(container);
      mockRect(stage, 900, 600);

      fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
      fireEvent.pointerMove(stage, { pointerId: 1, clientX: 380, clientY: 102 });
      fireEvent.pointerUp(stage, { pointerId: 1, clientX: 380, clientY: 102, button: 0 });

      expect(onSwipe).not.toHaveBeenCalled();
      expect(stage).not.toHaveAttribute("data-drag");
      expect(stage).toHaveAttribute("data-snap", "true");

      act(() => {
        vi.advanceTimersByTime(200);
      });

      expect(stage).not.toHaveAttribute("data-snap");
    } finally {
      vi.useRealTimers();
    }
  });

  it("rubber-bands at the last spread but still turns forward", () => {
    const onSwipe = vi.fn();
    const props = makeProps({ chapter: makeChapter(10), spreadIndex: 4, onSwipe });
    const { container } = render(<PagedView {...props} />);
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 280, clientY: 102 });

    expect(stage).toHaveAttribute("data-drag", "edge");
    expect(stage.style.getPropertyValue("--kx-drag-current")).toBe("-30px");
    expect(container.querySelector('[data-spread="5"]')).toBeNull();

    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 280, clientY: 102, button: 0 });
    expect(onSwipe).toHaveBeenCalledWith("next");
  });

  it("does not preview a drag when the page turn animation is off", () => {
    const onSwipe = vi.fn();
    const { container } = render(
      <PagedView {...makeProps({ onSwipe, animateTurns: false, spreadIndex: 0 })} />,
    );
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 280, clientY: 102 });

    expect(stage).not.toHaveAttribute("data-drag");
    expect(stage.style.getPropertyValue("--kx-drag-current")).toBe("");

    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 280, clientY: 102, button: 0 });
    expect(onSwipe).toHaveBeenCalledWith("next");
  });

  it("slides the outgoing spread out and the incoming spread in", () => {
    vi.useFakeTimers();
    try {
      const props = makeProps({ spreadIndex: 0 });
      const { container, rerender } = render(<PagedView {...props} />);

      rerender(<PagedView {...props} spreadIndex={1} />);

      expect(container.querySelector('[data-spread="0"]')).toHaveAttribute(
        "data-transition",
        "out-next",
      );
      expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");

      // The slide state clears on a timer that matches the CSS duration.
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(container.querySelector("[data-transition]")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks a backward turn so the slide runs the other way", () => {
    const props = makeProps({ spreadIndex: 1 });
    const { container, rerender } = render(<PagedView {...props} />);

    rerender(<PagedView {...props} spreadIndex={0} />);

    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute(
      "data-transition",
      "out-prev",
    );
  });

  it("turns instantly when the page turn animation is disabled", () => {
    const props = makeProps({ spreadIndex: 0, animateTurns: false });
    const { container, rerender } = render(<PagedView {...props} />);

    rerender(<PagedView {...props} spreadIndex={1} />);

    expect(container.querySelector("[data-transition]")).toBeNull();
  });

  it("does not animate jumps across several spreads", () => {
    const props = makeProps({ chapter: makeChapter(10), spreadIndex: 0 });
    const { container, rerender } = render(<PagedView {...props} />);

    rerender(<PagedView {...props} spreadIndex={4} />);

    expect(container.querySelector("[data-transition]")).toBeNull();
  });

  it("keeps the outgoing spread mounted during the slide outside the mount window", () => {
    const props = makeProps({ spreadIndex: 0, mountWindow: 0 });
    const { container, rerender } = render(<PagedView {...props} />);

    rerender(<PagedView {...props} spreadIndex={1} />);

    expect(container.querySelector('[data-spread="0"]')).toHaveAttribute(
      "data-transition",
      "out-next",
    );
  });

  it("prefetches the next spread without mounting it", async () => {
    const onPageError = vi.fn();
    const fetchPage = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => {
        throw new Error("network down");
      },
    );
    const { container } = render(
      <PagedView {...makeProps({ fetchPage, onPageError, mountWindow: 0 })} />,
    );

    await waitFor(() => expect(onPageError).toHaveBeenCalledWith(0));

    expect(container.querySelector('[data-spread="1"]')).toBeNull();
    const urls = fetchPage.mock.calls.map(([url]) => url);
    expect(urls).toContain("/pages/page-1.jpg");
    expect(urls).toContain("/pages/page-3.jpg");
    expect(urls).toContain("/pages/page-4.jpg");
  });

  it("does not re-request prefetched or loaded pages when unrelated props change", async () => {
    const pending = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      () => new Promise<Blob>(() => {}),
    );
    const pendingProps = makeProps({ fetchPage: pending, mountWindow: 0 });
    const first = render(<PagedView {...pendingProps} />);

    await waitFor(() =>
      expect(pending.mock.calls.some(([url]) => url === "/pages/page-3.jpg")).toBe(true),
    );
    const count = (url: string) =>
      pending.mock.calls.filter(([calledUrl]) => calledUrl === url).length;
    const before = count("/pages/page-3.jpg");

    first.rerender(<PagedView {...pendingProps} attempts={new Map<number, number>()} />);
    expect(count("/pages/page-3.jpg")).toBe(before);
    first.unmount();

    const firstFetch = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => new Blob(["page"], { type: "image/jpeg" }),
    );
    const secondFetch = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => new Blob(["page"], { type: "image/jpeg" }),
    );
    const loadedProps = makeProps({ fetchPage: firstFetch });
    const second = render(<PagedView {...loadedProps} />);

    await screen.findByAltText("page-1.jpg");
    const loadedCalls = firstFetch.mock.calls.length;

    second.rerender(<PagedView {...loadedProps} fetchPage={secondFetch} />);
    expect(secondFetch).not.toHaveBeenCalled();
    expect(firstFetch.mock.calls.length).toBe(loadedCalls);
  });
});

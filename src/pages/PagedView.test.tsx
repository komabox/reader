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
    const onTapZone = vi.fn();
    const { container } = render(<PagedView {...makeProps({ onTapZone })} />);
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.click(stage, { clientX: 90, detail: 1 });
    fireEvent.click(stage, { clientX: 450, detail: 1 });
    fireEvent.click(stage, { clientX: 810, detail: 1 });

    expect(onTapZone.mock.calls).toEqual([
      ["left", 1],
      ["middle", 1],
      ["right", 1],
    ]);
  });

  it("turns to the next page on a leftward swipe in ltr", () => {
    const onSwipe = vi.fn();
    const { container } = render(<PagedView {...makeProps({ onSwipe })} />);
    const stage = getStage(container);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 100, button: 0 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 200, clientY: 102, button: 0 });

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

  it("forwards all supplied pointer handlers", () => {
    const pointerHandlers = {
      onPointerDown: vi.fn(),
      onPointerMove: vi.fn(),
      onPointerUp: vi.fn(),
      onPointerCancel: vi.fn(),
      onClick: vi.fn(),
    };
    const { container } = render(<PagedView {...makeProps({ pointerHandlers })} />);
    const stage = getStage(container);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 300, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 290, clientY: 100 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 290, clientY: 100, button: 0 });
    fireEvent.pointerCancel(stage, { pointerId: 1 });
    fireEvent.click(stage, { clientX: 10, detail: 1 });

    expect(pointerHandlers.onPointerDown).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onPointerMove).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onPointerUp).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onPointerCancel).toHaveBeenCalledTimes(1);
    expect(pointerHandlers.onClick).toHaveBeenCalledTimes(1);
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

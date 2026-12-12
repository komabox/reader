// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { buildSpreads } from "../layout/spreads";
import { defaultSettingsFor } from "../settings/defaults";
import type { ReaderSettings } from "../settings/types";
import type { ReaderChapter } from "../types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import { PagedView, type PagedViewProps } from "./PagedView";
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
    swipeEnabled: true,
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
  } as DOMRect);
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
    expect(active).not.toHaveAttribute("aria-hidden");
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

  it("prefetches the next spread and reports fetch failures", async () => {
    const onPageError = vi.fn();
    const fetchPage = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => {
        throw new Error("network down");
      },
    );
    render(<PagedView {...makeProps({ fetchPage, onPageError })} />);

    await waitFor(() => expect(onPageError).toHaveBeenCalledWith(0));

    const urls = fetchPage.mock.calls.map(([url]) => url);
    expect(urls).toContain("/pages/page-1.jpg");
    expect(urls).toContain("/pages/page-3.jpg");
    expect(urls).toContain("/pages/page-4.jpg");
  });
});

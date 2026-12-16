// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReaderChapter, ReaderSource } from "../types";
import {
  advance,
  flushPromises,
  makeChapter,
  makeSource,
  readerRoot,
} from "../test/readerFixtures";
import { Reader } from "./Reader";

afterEach(() => {
  vi.useRealTimers();
});

describe("Reader loading", () => {
  it("loads a chapter on mount and renders the first spread", async () => {
    const source = makeSource();
    const { container } = render(<Reader source={source} storage={null} />);

    expect(await screen.findByAltText("page-1.jpg")).toBeInTheDocument();
    expect(screen.getByAltText("page-2.jpg")).toBeInTheDocument();
    expect(source.loadChapter).toHaveBeenCalledTimes(1);

    const root = readerRoot(container);
    expect(root).toHaveAttribute("role", "region");
    expect(root).toHaveAttribute("aria-label", "Comic reader");
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(root).toHaveAttribute("data-mode", "double");
    expect(root).toHaveAttribute("data-direction", "ltr");
    expect(root).toHaveAttribute("data-chrome", "visible");
    expect(root).toHaveAttribute("data-progress", "left");
  });

  it("shows a loading status while the chapter request is pending", async () => {
    let resolveChapter: ((chapter: ReaderChapter) => void) | undefined;
    const loadChapter = vi.fn<ReaderSource["loadChapter"]>(
      () =>
        new Promise<ReaderChapter>((resolve) => {
          resolveChapter = resolve;
        }),
    );
    const source = makeSource({ loadChapter });
    const { container } = render(<Reader source={source} storage={null} />);

    const root = readerRoot(container);
    expect(root).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Loading chapter…");
    const selectorLabel = await screen.findByRole("button", { name: "Loading chapter…" });
    expect(selectorLabel.querySelector(".kx-chapter-selector__spinner")).not.toBeNull();

    await act(async () => {
      resolveChapter?.(makeChapter());
      await Promise.resolve();
    });

    expect(await screen.findByAltText("page-1.jpg")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(root).toHaveAttribute("aria-busy", "false");
  });

  it("does not reload the chapter when an inline source identity changes", async () => {
    const source = makeSource();
    const { rerender } = render(<Reader source={source} storage={null} />);

    await screen.findByAltText("page-1.jpg");
    expect(source.loadChapter).toHaveBeenCalledTimes(1);

    rerender(<Reader source={{ ...source }} storage={null} />);

    expect(source.loadChapter).toHaveBeenCalledTimes(1);
    expect(screen.getByAltText("page-1.jpg")).toBeInTheDocument();
  });

  it("marks a hanging mounted page stalled after the watchdog", async () => {
    vi.useFakeTimers();
    try {
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(
        () => new Promise<Blob>(() => {}),
      );
      const source = makeSource({ fetchPage });

      render(<Reader source={source} storage={null} watchdogMs={50} />);
      await flushPromises();

      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();

      await advance(1000);

      expect(screen.getByText("Page 1 is taking too long")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("recovers a stalled page when its blob resolves after the watchdog", async () => {
    vi.useFakeTimers();
    try {
      const pending: Array<(blob: Blob) => void> = [];
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(
        () =>
          new Promise<Blob>((resolve) => {
            pending.push(resolve);
          }),
      );
      const source = makeSource({ fetchPage });

      render(<Reader source={source} storage={null} watchdogMs={50} />);
      await flushPromises();
      await advance(1000);

      expect(screen.getByText("Page 1 is taking too long")).toBeInTheDocument();
      expect(screen.queryByAltText("page-1.jpg")).not.toBeInTheDocument();

      await act(async () => {
        for (const resolve of pending) {
          resolve(new Blob(["page"], { type: "image/jpeg" }));
        }
        for (let index = 0; index < 10; index += 1) await Promise.resolve();
      });

      const img = screen.getByAltText("page-1.jpg");
      expect(img).toBeInTheDocument();

      fireEvent.load(img);

      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("retries a failed page with a cache-busted URL from the retry button", async () => {
    const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(async (url) => {
      if (url === "/pages/page-1.jpg") throw new Error("network down");
      return new Blob(["page"], { type: "image/jpeg" });
    });
    const source = makeSource({ fetchPage });
    render(<Reader source={source} storage={null} settings={{ mode: "single" }} mountWindow={0} />);

    const retry = await screen.findByRole("button", { name: "Retry" });
    await userEvent.click(retry);
    await waitFor(() =>
      expect(fetchPage.mock.calls.some(([url]) => url === "/pages/page-1.jpg?retry=1")).toBe(true),
    );
    expect(await screen.findByAltText("page-1.jpg")).toBeInTheDocument();
  });

  it("stalls an offline page failure and surfaces the connection message", async () => {
    const onlineSpy = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      const onError = vi.fn();
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(async () => {
        throw new Error("network down");
      });
      const source = makeSource({ fetchPage });

      render(<Reader source={source} storage={null} onError={onError} />);

      expect(await screen.findByText("Page 1 is taking too long")).toBeInTheDocument();
      expect(screen.queryByText("Page 1 couldn't load")).not.toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: "Retry" }).length).toBeGreaterThan(0);
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "page",
          page: 0,
          message: expect.stringContaining("Retry connection"),
        }),
      );
    } finally {
      onlineSpy.mockRestore();
    }
  });

  it("reports a chapter load failure and renders a retry button", async () => {
    const onError = vi.fn();
    const loadChapter = vi.fn<ReaderSource["loadChapter"]>(async () => {
      throw new Error("boom");
    });
    const source = makeSource({ loadChapter });

    render(<Reader source={source} storage={null} onError={onError} />);

    expect(await screen.findByText("boom")).toBeInTheDocument();
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "chapter", message: "boom" }),
    );

    const retry = screen.getByRole("button", { name: "Retry" });
    await userEvent.click(retry);
    await waitFor(() => expect(loadChapter).toHaveBeenCalledTimes(2));
  });

  it("polls a placeholder chapter and jumps to page zero when it becomes ready", async () => {
    vi.useFakeTimers();
    try {
      const placeholder = makeChapter({
        ready: false,
        transfer: { state: "downloading", progress: 0.4 },
      });
      const ready = makeChapter({ ready: true });
      const refreshChapter = vi.fn<NonNullable<ReaderSource["refreshChapter"]>>();
      refreshChapter
        .mockResolvedValueOnce({
          ...placeholder,
          transfer: { state: "downloading", progress: 0.6 },
        })
        .mockResolvedValueOnce(ready);
      const source = makeSource({
        loadChapter: vi.fn(async () => placeholder),
        refreshChapter,
      });
      const onPageChange = vi.fn();

      const { container } = render(
        <Reader
          source={source}
          storage={null}
          initialPage={2}
          pollIntervalMs={1000}
          onPageChange={onPageChange}
        />,
      );

      await flushPromises();

      expect(screen.getByText("Transfer in progress")).toBeInTheDocument();
      expect(screen.getByText("40%")).toBeInTheDocument();
      expect(onPageChange).not.toHaveBeenCalled();

      await advance(1000);

      expect(refreshChapter).toHaveBeenCalledTimes(1);
      expect(screen.getByText("60%")).toBeInTheDocument();
      expect(onPageChange).not.toHaveBeenCalled();

      await advance(1000);

      expect(refreshChapter).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("Transfer in progress")).not.toBeInTheDocument();
      expect(screen.getByAltText("page-1.jpg")).toBeInTheDocument();
      expect(onPageChange).toHaveBeenCalledWith(0, expect.objectContaining({ id: "c1" }));

      const activeSpread = container.querySelector<HTMLElement>(
        '[data-spread][data-active="true"]',
      );
      expect(activeSpread).toHaveAttribute("data-spread", "0");

      await advance(5000);
      expect(refreshChapter).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps placeholder pages out of the watchdog until the chapter is ready", async () => {
    vi.useFakeTimers();
    try {
      const placeholder = makeChapter({
        ready: false,
        transfer: { state: "downloading", progress: 0.3 },
      });
      const ready = makeChapter({ ready: true });
      const refreshChapter = vi
        .fn<NonNullable<ReaderSource["refreshChapter"]>>()
        .mockResolvedValueOnce(placeholder)
        .mockResolvedValueOnce(placeholder)
        .mockResolvedValueOnce(ready);
      const source = makeSource({
        loadChapter: vi.fn(async () => placeholder),
        refreshChapter,
      });

      render(<Reader source={source} storage={null} watchdogMs={50} pollIntervalMs={1000} />);
      await flushPromises();

      expect(screen.getByText("Transfer in progress")).toBeInTheDocument();

      await advance(1000);
      await advance(1000);

      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();

      await advance(1000);
      await flushPromises();

      expect(screen.getByAltText("page-1.jpg")).toBeInTheDocument();
      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("aborts the chapter request on unmount", () => {
    let signal: AbortSignal | undefined;
    const loadChapter = vi.fn<ReaderSource["loadChapter"]>(({ signal: nextSignal }) => {
      signal = nextSignal;
      return new Promise<ReaderChapter>(() => {});
    });
    const source = makeSource({ loadChapter });

    const { unmount } = render(<Reader source={source} storage={null} />);
    expect(signal).toBeDefined();

    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("renders the empty-chapter message or host empty slot when a chapter has no pages", async () => {
    const messageSource = makeSource({
      loadChapter: vi.fn(async () => makeChapter({ pages: [] })),
    });
    const messageRender = render(<Reader source={messageSource} storage={null} />);
    expect(await screen.findByText("This chapter has no pages")).toBeInTheDocument();
    messageRender.unmount();

    const slotSource = makeSource({
      loadChapter: vi.fn(async () => makeChapter({ pages: [] })),
    });
    render(<Reader source={slotSource} storage={null} slots={{ empty: <p>Nothing here</p> }} />);

    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
    expect(screen.queryByText("This chapter has no pages")).not.toBeInTheDocument();
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  findObserver,
  makeSource,
  mockRect,
  readerRoot,
  tap,
  useTestIntersectionObserver,
} from "../test/readerFixtures";
import { Reader } from "./Reader";

describe("Reader strip", () => {
  it("renders the long strip instead of paged spreads in strip mode", async () => {
    useTestIntersectionObserver();
    const source = makeSource();
    const { container } = render(
      <Reader source={source} storage={null} settings={{ mode: "strip" }} />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());

    expect(container.querySelector(".kx-paged")).toBeNull();
    expect(container.querySelector("[data-spread]")).toBeNull();
    expect(readerRoot(container)).toHaveAttribute("data-mode", "strip");
    expect(container.querySelectorAll(".kx-strip-page")).toHaveLength(4);
  });

  it("toggles the chrome on a double middle tap in strip mode", async () => {
    useTestIntersectionObserver();
    const { container } = render(
      <Reader source={makeSource()} storage={null} settings={{ mode: "strip" }} />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    mockRect(strip, 900, 600);

    tap(strip, 450, 1);
    tap(strip, 450, 2);

    expect(readerRoot(container)).toHaveAttribute("data-chrome", "hidden");
  });

  it("does not turn pages from strip edge taps", async () => {
    useTestIntersectionObserver();
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader
        source={makeSource()}
        storage={null}
        settings={{ mode: "strip" }}
        onPageChange={onPageChange}
      />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    mockRect(strip, 900, 600);

    fireEvent.click(strip, { clientX: 810, detail: 1 });

    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("positions the strip at initialPage on mount", async () => {
    useTestIntersectionObserver();
    const scrolled: Array<{
      element: Element;
      behavior: ScrollBehavior | undefined;
      scrollBehavior: string;
    }> = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = vi.fn(function (
      this: Element,
      arg?: boolean | ScrollIntoViewOptions,
    ) {
      scrolled.push({
        element: this,
        behavior: typeof arg === "object" ? arg.behavior : undefined,
        scrollBehavior: this.closest<HTMLElement>(".kx-strip")?.style.scrollBehavior ?? "",
      });
    });

    try {
      const { container } = render(
        <Reader
          source={makeSource()}
          storage={null}
          initialPage={2}
          settings={{ mode: "strip" }}
        />,
      );

      await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
      await waitFor(() => expect(scrolled).toHaveLength(1));
      expect(scrolled[0]?.element.getAttribute("data-page")).toBe("3");
      // The strip CSS smooths scrolling, but positioning must still snap.
      expect(scrolled[0]?.behavior).toBe("instant");
      expect(scrolled[0]?.scrollBehavior).toBe("auto");

      // An observer reporting the same page must not trigger another scroll.
      const viewport = findObserver("-1px 0px 0px 0px");
      const target = container.querySelector('.kx-strip-page[data-page="3"]');
      const nextTarget = container.querySelector('.kx-strip-page[data-page="4"]');
      if (target === null || nextTarget === null) throw new Error("strip observer missing");
      act(() => {
        viewport.emit([{ target, isIntersecting: true }]);
      });
      expect(scrolled).toHaveLength(1);

      // Scrolling naturally into a different page must update reading state
      // without snapping the viewport back to the top of that page.
      act(() => {
        viewport.emit([
          { target, isIntersecting: false },
          { target: nextTarget, isIntersecting: true },
        ]);
      });
      expect(scrolled).toHaveLength(1);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("jumps to the top without a smooth scroll when the chapter changes", async () => {
    useTestIntersectionObserver();
    const source = makeSource();
    const scrolled: Array<{
      page: string | null;
      behavior: ScrollBehavior | undefined;
      scrollBehavior: string;
    }> = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = vi.fn(function (
      this: Element,
      arg?: boolean | ScrollIntoViewOptions,
    ) {
      scrolled.push({
        page: this.getAttribute("data-page"),
        behavior: typeof arg === "object" ? arg.behavior : undefined,
        scrollBehavior: this.closest<HTMLElement>(".kx-strip")?.style.scrollBehavior ?? "",
      });
    });

    try {
      const { container, rerender } = render(
        <Reader
          source={source}
          storage={null}
          chapterId="c1"
          settings={{ mode: "strip", scrollStyle: "smooth" }}
        />,
      );

      await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
      scrolled.length = 0;

      rerender(
        <Reader
          source={source}
          storage={null}
          chapterId="c2"
          settings={{ mode: "strip", scrollStyle: "smooth" }}
        />,
      );

      await waitFor(() => expect(scrolled.length).toBeGreaterThan(0));
      expect(scrolled[0]).toMatchObject({
        page: "1",
        behavior: "instant",
        scrollBehavior: "auto",
      });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("keeps the current image centered when the strip width changes", async () => {
    useTestIntersectionObserver();
    const source = makeSource();
    const view = (width: number) => (
      <Reader
        source={source}
        storage={null}
        page={2}
        settings={{ mode: "strip", stripWidth: width }}
      />
    );
    const { container, rerender } = render(view(70));

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    await act(async () => {});

    const strip = container.querySelector<HTMLElement>(".kx-strip");
    const pages = Array.from(container.querySelectorAll<HTMLElement>(".kx-strip-page"));
    if (strip === null || pages.length < 3) throw new Error("strip pages not rendered");

    pages.forEach((element, index) => {
      Object.defineProperty(element, "offsetTop", { configurable: true, value: index * 500 });
      Object.defineProperty(element, "offsetHeight", { configurable: true, value: 500 });
    });
    Object.defineProperty(strip, "clientHeight", { configurable: true, value: 600 });
    Object.defineProperty(strip, "scrollHeight", { configurable: true, value: 3000 });
    // The viewport center (1000 + 600 / 2) sits inside the third page.
    Object.defineProperty(strip, "scrollTop", { configurable: true, writable: true, value: 1000 });
    const scrollTo = vi.fn();
    strip.scrollTo = scrollTo;

    // Let the scroll sampler record the centered page before resizing.
    strip.dispatchEvent(new Event("scroll"));
    await act(async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });

    rerender(view(80));

    // Center page 3 (offsetTop 1000, height 500) in a 600px viewport.
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 950, behavior: "instant" }));
  });

  it("jumps the strip to the target page instantly from the progress bar", async () => {
    useTestIntersectionObserver();
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader
        source={makeSource()}
        storage={null}
        settings={{ mode: "strip" }}
        onPageChange={onPageChange}
      />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    // The strip is a lazy chunk, so let its mount callback and the initial
    // positioning effect settle before replacing the target's scroll spy.
    await act(async () => {});

    const target = container.querySelector<HTMLElement>('.kx-strip-page[data-page="3"]');
    if (target === null) throw new Error("target strip page not rendered");
    const scrollIntoView = vi.fn();
    target.scrollIntoView = scrollIntoView;

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "instant", block: "start" });
    expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });

  it("reuses cached page blobs and measured sizes when switching between paged and strip modes", async () => {
    useTestIntersectionObserver();
    const fetchPage = vi.fn<(url: string, init: { signal: AbortSignal }) => Promise<Blob>>(
      async () => new Blob(["page"], { type: "image/jpeg" }),
    );
    const source = makeSource({ fetchPage });
    const { container, rerender } = render(
      <Reader source={source} storage={null} settings={{ mode: "single" }} />,
    );

    const pagedImg = await screen.findByAltText("page-1.jpg");
    Object.defineProperty(pagedImg, "naturalWidth", { configurable: true, value: 1200 });
    Object.defineProperty(pagedImg, "naturalHeight", { configurable: true, value: 1800 });
    fireEvent.load(pagedImg);

    const callsForPage1 = () =>
      fetchPage.mock.calls.filter(([url]) => url === "/pages/page-1.jpg").length;
    expect(callsForPage1()).toBe(1);

    // Switch to strip mode: page 1 keeps its measured aspect and is not re-fetched.
    rerender(<Reader source={source} storage={null} settings={{ mode: "strip" }} />);
    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());

    const page1Box = container.querySelector<HTMLElement>('.kx-strip-page[data-page="1"]');
    expect(page1Box).toHaveStyle({ aspectRatio: "1200 / 1800" });

    const loadObserver = findObserver("2500px 0px");
    if (page1Box === null) throw new Error("strip page 1 not rendered");
    act(() => {
      loadObserver.emit([{ target: page1Box, isIntersecting: true }]);
    });
    await screen.findByAltText("page-1.jpg");
    expect(callsForPage1()).toBe(1);
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import {
  centerPageInStrip,
  findStripPage,
  pageIndexAtViewportCenter,
  scrollContainerTo,
  startPageAtTop,
  stripPageIndex,
  withInstantScroll,
} from "./stripDom";

function makeStrip(): { container: HTMLDivElement; page: (index: number) => HTMLDivElement } {
  const container = document.createElement("div");
  Object.defineProperty(container, "clientHeight", { configurable: true, value: 400 });
  Object.defineProperty(container, "scrollHeight", { configurable: true, value: 2000 });
  Object.defineProperty(container, "scrollTop", {
    configurable: true,
    writable: true,
    value: 0,
  });
  const page = (index: number) => {
    const element = document.createElement("div");
    element.className = "kx-strip-page";
    element.dataset.page = String(index + 1);
    Object.defineProperty(element, "offsetTop", { configurable: true, value: index * 600 });
    Object.defineProperty(element, "offsetHeight", { configurable: true, value: 500 });
    container.append(element);
    return element;
  };
  return { container, page };
}

describe("stripDom", () => {
  it("parses valid 1-based data-page attributes into 0-based indexes", () => {
    const { page } = makeStrip();
    expect(stripPageIndex(page(2))).toBe(2);

    const invalid = document.createElement("div");
    invalid.dataset.page = "0";
    expect(stripPageIndex(invalid)).toBeNull();
    invalid.dataset.page = "abc";
    expect(stripPageIndex(invalid)).toBeNull();
  });

  it("finds pages by 1-based data attribute", () => {
    const { container, page } = makeStrip();
    const second = page(1);
    expect(findStripPage(container, 1)).toBe(second);
    expect(findStripPage(container, 9)).toBeNull();
  });

  it("falls back to scrollTop when scrollTo is unavailable", () => {
    const container = document.createElement("div");
    Object.defineProperty(container, "scrollTo", { configurable: true, value: undefined });
    scrollContainerTo(container, 120, "smooth");
    expect(container.scrollTop).toBe(120);
  });

  it("forces scrollBehavior to auto during withInstantScroll and restores it even on throw", () => {
    const container = document.createElement("div");
    container.style.scrollBehavior = "smooth";

    let during = "";
    const result = withInstantScroll(container, () => {
      during = container.style.scrollBehavior;
      return "done";
    });
    expect(during).toBe("auto");
    expect(result).toBe("done");
    expect(container.style.scrollBehavior).toBe("smooth");

    expect(() =>
      withInstantScroll(container, () => {
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(container.style.scrollBehavior).toBe("smooth");
  });

  it("starts a page at the top with instant scrolling and restores smooth style", () => {
    const { container, page } = makeStrip();
    const target = page(2);
    const scrollIntoView = vi.fn();
    target.scrollIntoView = scrollIntoView;
    container.style.scrollBehavior = "smooth";

    expect(startPageAtTop(container, 2)).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "instant", block: "start" });
    expect(container.style.scrollBehavior).toBe("smooth");
    expect(startPageAtTop(container, 9)).toBe(false);
  });

  it("centers a page in the viewport and clamps to the scroll range", () => {
    const { container, page } = makeStrip();
    page(0);
    page(1);
    const scrollTo = vi.fn();
    container.scrollTo = scrollTo;

    expect(centerPageInStrip(container, 1)).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith({ top: 650, behavior: "instant" });
    expect(centerPageInStrip(container, 9)).toBe(false);
  });

  it("returns the page covering the viewport center or the nearest page in a gap", () => {
    const { container, page } = makeStrip();
    page(0);
    page(1);
    page(2);

    // Center at 200 -> inside page 1 (0..500).
    expect(pageIndexAtViewportCenter(container)).toBe(0);

    // Center at 540 -> in gap between page 1 (..500) and page 2 (600..), closer to page 1.
    container.scrollTop = 340;
    expect(pageIndexAtViewportCenter(container)).toBe(0);

    // Center at 700 -> inside page 2 (600..1100).
    container.scrollTop = 500;
    expect(pageIndexAtViewportCenter(container)).toBe(1);

    const empty = document.createElement("div");
    expect(pageIndexAtViewportCenter(empty)).toBeNull();
  });
});

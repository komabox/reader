import { describe, expect, it } from "vitest";
import {
  buildSpreads,
  isLandscapePage,
  pageAspectRatio,
  readingPageForSpread,
  spreadIndexForPage,
} from "./spreads";

const landscape = (...idx: number[]) => new Set(idx);

describe("buildSpreads", () => {
  it("makes one page per spread in single mode", () => {
    expect(
      buildSpreads({ pageCount: 3, mode: "single", direction: "ltr", offsetDoublePage: false }),
    ).toEqual([{ pages: [0] }, { pages: [1] }, { pages: [2] }]);
  });

  it("pairs pages in double mode", () => {
    expect(
      buildSpreads({ pageCount: 5, mode: "double", direction: "ltr", offsetDoublePage: false }),
    ).toEqual([{ pages: [0, 1] }, { pages: [2, 3] }, { pages: [4] }]);
  });

  it("leaves page one alone with offset", () => {
    expect(
      buildSpreads({ pageCount: 5, mode: "double", direction: "ltr", offsetDoublePage: true }),
    ).toEqual([{ pages: [0] }, { pages: [1, 2] }, { pages: [3, 4] }]);
  });

  it("reverses pages inside a spread for rtl, not spread order", () => {
    expect(
      buildSpreads({ pageCount: 5, mode: "double", direction: "rtl", offsetDoublePage: false }),
    ).toEqual([{ pages: [1, 0] }, { pages: [3, 2] }, { pages: [4] }]);
  });

  it("gives landscape pages their own spread and breaks pairing", () => {
    expect(
      buildSpreads({
        pageCount: 5,
        mode: "double",
        direction: "ltr",
        offsetDoublePage: false,
        landscapePages: landscape(1),
      }),
    ).toEqual([{ pages: [0] }, { pages: [1] }, { pages: [2, 3] }, { pages: [4] }]);
  });

  it("handles offset plus landscape", () => {
    expect(
      buildSpreads({
        pageCount: 4,
        mode: "double",
        direction: "ltr",
        offsetDoublePage: true,
        landscapePages: landscape(1),
      }),
    ).toEqual([{ pages: [0] }, { pages: [1] }, { pages: [2, 3] }]);
  });

  it("never pairs when the second page is landscape", () => {
    expect(
      buildSpreads({
        pageCount: 3,
        mode: "double",
        direction: "ltr",
        offsetDoublePage: false,
        landscapePages: landscape(1),
      }),
    ).toEqual([{ pages: [0] }, { pages: [1] }, { pages: [2] }]);
  });

  it("returns nothing for zero pages", () => {
    expect(
      buildSpreads({ pageCount: 0, mode: "double", direction: "ltr", offsetDoublePage: false }),
    ).toEqual([]);
  });

  it("leaves single mode as one page per spread regardless of landscape pages", () => {
    expect(
      buildSpreads({
        pageCount: 2,
        mode: "single",
        direction: "ltr",
        offsetDoublePage: false,
        landscapePages: landscape(1),
      }),
    ).toEqual([{ pages: [0] }, { pages: [1] }]);
  });
});

describe("helpers", () => {
  const spreads = buildSpreads({
    pageCount: 4,
    mode: "double",
    direction: "rtl",
    offsetDoublePage: false,
  });

  it("finds the spread containing a page", () => {
    expect(spreadIndexForPage(spreads, 0)).toBe(0);
    expect(spreadIndexForPage(spreads, 2)).toBe(1);
    expect(spreadIndexForPage(spreads, 99)).toBe(-1);
  });

  it("reports the reading-order first page of a spread", () => {
    expect(readingPageForSpread({ pages: [3, 2] })).toBe(2);
  });

  it("detects landscape from explicit flag or dimensions", () => {
    expect(isLandscapePage({ index: 0, name: "a", landscape: true })).toBe(true);
    expect(isLandscapePage({ index: 0, name: "a", width: 1600, height: 900 })).toBe(true);
    expect(isLandscapePage({ index: 0, name: "a", width: 900, height: 1600 })).toBe(false);
    expect(isLandscapePage({ index: 0, name: "a" })).toBe(false);
  });

  it("uses measured dimensions only when metadata dimensions are absent", () => {
    expect(isLandscapePage({ index: 0, name: "a" }, { width: 1600, height: 900 })).toBe(true);
    expect(isLandscapePage({ index: 0, name: "a" }, { width: 900, height: 1600 })).toBe(false);
    expect(
      isLandscapePage(
        { index: 0, name: "a", width: 900, height: 1600 },
        { width: 1600, height: 900 },
      ),
    ).toBe(false);
  });

  it("computes aspect ratios from metadata, measured size, or neither", () => {
    expect(pageAspectRatio({ index: 0, name: "a", width: 1600, height: 800 })).toBe("1600/800");
    expect(pageAspectRatio({ index: 0, name: "a" }, { width: 800, height: 1600 })).toBe("800/1600");
    expect(pageAspectRatio({ index: 0, name: "a" })).toBeUndefined();
  });
});

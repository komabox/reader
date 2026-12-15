import { describe, expect, it } from "vitest";
import { resolveKeyAction } from "./keys";

const paged = { mode: "double", direction: "ltr", panel: null } as const;
const strip = { mode: "strip", direction: "ltr", panel: null } as const;
const rtl = { mode: "single", direction: "rtl", panel: null } as const;
const k = (key: string, extra: Record<string, unknown> = {}) => ({ key, ...extra });

describe("paged keys", () => {
  it("maps arrows to pages", () => {
    expect(resolveKeyAction(k("ArrowLeft"), paged)).toEqual({ type: "prevPage" });
    expect(resolveKeyAction(k("ArrowRight"), paged)).toEqual({ type: "nextPage" });
  });
  it("swaps arrows in rtl", () => {
    expect(resolveKeyAction(k("ArrowLeft"), rtl)).toEqual({ type: "nextPage" });
    expect(resolveKeyAction(k("ArrowRight"), rtl)).toEqual({ type: "prevPage" });
  });
  it("uses space for next page", () => {
    expect(resolveKeyAction(k(" "), paged)).toEqual({ type: "nextPage" });
  });
  it("toggles offset with G in double mode only", () => {
    expect(resolveKeyAction(k("g"), paged)).toEqual({ type: "toggleOffset" });
    expect(resolveKeyAction(k("G"), { ...paged, mode: "single" })).toBeNull();
  });
});

describe("strip keys", () => {
  it("maps vertical keys to scroll", () => {
    expect(resolveKeyAction(k("ArrowDown"), strip)).toEqual({ type: "scroll", direction: "down" });
    expect(resolveKeyAction(k("ArrowUp"), strip)).toEqual({ type: "scroll", direction: "up" });
    expect(resolveKeyAction(k("PageDown"), strip)).toEqual({ type: "scroll", direction: "down" });
    expect(resolveKeyAction(k("PageUp"), strip)).toEqual({ type: "scroll", direction: "up" });
    expect(resolveKeyAction(k(" "), strip)).toEqual({ type: "scroll", direction: "down" });
  });
  it("jumps home and end", () => {
    expect(resolveKeyAction(k("Home"), strip)).toEqual({ type: "jump", to: "start" });
    expect(resolveKeyAction(k("End"), strip)).toEqual({ type: "jump", to: "end" });
  });
  it("uses horizontal arrows for chapters", () => {
    expect(resolveKeyAction(k("ArrowLeft"), strip)).toEqual({ type: "prevChapter" });
    expect(resolveKeyAction(k("ArrowRight"), strip)).toEqual({ type: "nextChapter" });
  });
});

describe("global keys", () => {
  it("maps the shared shortcuts", () => {
    expect(resolveKeyAction(k("["), paged)).toEqual({ type: "prevChapter" });
    expect(resolveKeyAction(k("]"), paged)).toEqual({ type: "nextChapter" });
    expect(resolveKeyAction(k("p"), paged)).toEqual({ type: "toggleAuto" });
    expect(resolveKeyAction(k("c"), paged)).toEqual({ type: "openPanel", panel: "chapters" });
    expect(resolveKeyAction(k("m"), paged)).toEqual({ type: "openPanel", panel: "comments" });
    expect(resolveKeyAction(k("s"), paged)).toEqual({ type: "openPanel", panel: "settings" });
    expect(resolveKeyAction(k("f"), paged)).toEqual({ type: "fullscreen" });
    expect(resolveKeyAction(k("x"), paged)).toEqual({ type: "toggleChrome" });
    expect(resolveKeyAction(k("?"), paged)).toEqual({ type: "openPanel", panel: "shortcuts" });
    expect(resolveKeyAction(k("h"), paged)).toEqual({ type: "openPanel", panel: "shortcuts" });
    expect(resolveKeyAction(k("Escape"), paged)).toEqual({ type: "escape" });
  });

  it("ignores typing targets and modifier chords", () => {
    expect(resolveKeyAction(k("ArrowRight", { targetTag: "INPUT" }), paged)).toBeNull();
    expect(resolveKeyAction(k("ArrowRight", { isContentEditable: true }), paged)).toBeNull();
    expect(resolveKeyAction(k("ArrowRight", { metaKey: true }), paged)).toBeNull();
    expect(resolveKeyAction(k("ArrowRight", { ctrlKey: true }), paged)).toBeNull();
    expect(resolveKeyAction(k("ArrowRight", { altKey: true }), paged)).toBeNull();
  });

  it("returns null for unknown keys", () => {
    expect(resolveKeyAction(k("z"), paged)).toBeNull();
  });

  it("closes a panel when its own shortcut is pressed while it is open", () => {
    const helpOpen = { ...paged, panel: "shortcuts" } as const;
    expect(resolveKeyAction(k("h"), helpOpen)).toEqual({ type: "close" });
    expect(resolveKeyAction(k("H"), helpOpen)).toEqual({ type: "close" });
    expect(resolveKeyAction(k("?"), helpOpen)).toEqual({ type: "close" });
    expect(resolveKeyAction(k("s"), helpOpen)).toBeNull();

    const settingsOpen = { ...paged, panel: "settings" } as const;
    expect(resolveKeyAction(k("s"), settingsOpen)).toEqual({ type: "close" });
    expect(resolveKeyAction(k("S"), settingsOpen)).toEqual({ type: "close" });
    expect(resolveKeyAction(k("h"), settingsOpen)).toBeNull();
    expect(resolveKeyAction(k("?"), settingsOpen)).toBeNull();

    const chaptersOpen = { ...paged, panel: "chapters" } as const;
    expect(resolveKeyAction(k("c"), chaptersOpen)).toEqual({ type: "close" });
    expect(resolveKeyAction(k("s"), chaptersOpen)).toBeNull();

    const commentsOpen = { ...paged, panel: "comments" } as const;
    expect(resolveKeyAction(k("m"), commentsOpen)).toEqual({ type: "close" });
  });
});

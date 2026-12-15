// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Overlay currently shown above the reader, or `null` when none is open.
 *
 * @example
 * ```ts
 * const panel: ReaderPanel = "settings";
 * ```
 */
export type ReaderPanel = "settings" | "chapters" | "comments" | "shortcuts";

/**
 * Action produced by a keyboard shortcut.
 *
 * @example
 * ```ts
 * const action: ReaderAction = { type: "nextPage" };
 * ```
 */
export type ReaderAction =
  | { type: "prevPage" }
  | { type: "nextPage" }
  | { type: "scroll"; direction: "up" | "down" }
  | { type: "jump"; to: "start" | "end" }
  | { type: "prevChapter" }
  | { type: "nextChapter" }
  | { type: "toggleAuto" }
  | { type: "toggleOffset" }
  | { type: "toggleChrome" }
  | { type: "fullscreen" }
  | { type: "escape" }
  | { type: "close" }
  | { type: "openPanel"; panel: ReaderPanel };

/**
 * The subset of a DOM keyboard event the resolver needs. Kept plain so the
 * module stays free of browser globals.
 *
 * @example
 * ```ts
 * const input: KeyInput = { key: "ArrowRight", shiftKey: false };
 * ```
 */
export interface KeyInput {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  targetTag?: string;
  isContentEditable?: boolean;
}

/**
 * Reader state that changes what a key means.
 *
 * @example
 * ```ts
 * const context: KeyContext = { mode: "double", direction: "rtl", panel: null };
 * ```
 */
export interface KeyContext {
  mode: "single" | "double" | "strip";
  direction: "ltr" | "rtl";
  panel: ReaderPanel | null;
}

const TYPING_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * Whether the event target accepts text, so reader shortcuts must not run.
 *
 * @example
 * ```ts
 * isTypingTarget({ key: "a", targetTag: "INPUT" }); // true
 * ```
 */
export function isTypingTarget(input: KeyInput): boolean {
  if (input.isContentEditable === true) return true;
  return input.targetTag !== undefined && TYPING_TAGS.has(input.targetTag.toUpperCase());
}

function isModifierChord(input: KeyInput): boolean {
  return input.metaKey === true || input.ctrlKey === true || input.altKey === true;
}

function resolveStripKey(key: string): ReaderAction | null {
  switch (key) {
    case "ArrowUp":
    case "PageUp":
      return { type: "scroll", direction: "up" };
    case "ArrowDown":
    case "PageDown":
      return { type: "scroll", direction: "down" };
    case " ":
      return { type: "scroll", direction: "down" };
    case "Home":
      return { type: "jump", to: "start" };
    case "End":
      return { type: "jump", to: "end" };
    case "ArrowLeft":
      return { type: "prevChapter" };
    case "ArrowRight":
      return { type: "nextChapter" };
    default:
      return null;
  }
}

function resolvePagedKey(key: string, context: KeyContext): ReaderAction | null {
  switch (key) {
    case "ArrowLeft":
      return { type: context.direction === "rtl" ? "nextPage" : "prevPage" };
    case "ArrowRight":
      return { type: context.direction === "rtl" ? "prevPage" : "nextPage" };
    case " ":
      return { type: "nextPage" };
    default:
      return context.mode === "double" && key.toLowerCase() === "g"
        ? { type: "toggleOffset" }
        : null;
  }
}

function resolveGlobalKey(key: string): ReaderAction | null {
  switch (key.toLowerCase()) {
    case "[":
      return { type: "prevChapter" };
    case "]":
      return { type: "nextChapter" };
    case "?":
    case "h":
      return { type: "openPanel", panel: "shortcuts" };
    case "p":
      return { type: "toggleAuto" };
    case "c":
      return { type: "openPanel", panel: "chapters" };
    case "m":
      return { type: "openPanel", panel: "comments" };
    case "s":
      return { type: "openPanel", panel: "settings" };
    case "f":
      return { type: "fullscreen" };
    case "x":
      return { type: "toggleChrome" };
    default:
      return null;
  }
}

/**
 * Map a key press to a reader action, or `null` when the key is unhandled.
 * Typing targets and meta/ctrl/alt chords are ignored; while a panel is open
 * only Escape and the shortcut that opens that same panel resolve, the latter
 * closing the panel.
 *
 * @example
 * ```ts
 * resolveKeyAction({ key: "ArrowLeft" }, { mode: "single", direction: "rtl", panel: null });
 * // { type: "nextPage" }
 * ```
 */
export function resolveKeyAction(input: KeyInput, context: KeyContext): ReaderAction | null {
  if (isTypingTarget(input) || isModifierChord(input)) return null;

  if (input.key === "Escape") return { type: "escape" };

  const globalAction = resolveGlobalKey(input.key);
  if (context.panel) {
    if (globalAction?.type === "openPanel" && globalAction.panel === context.panel) {
      return { type: "close" };
    }
    return null;
  }

  const modeAction =
    context.mode === "strip" ? resolveStripKey(input.key) : resolvePagedKey(input.key, context);
  if (modeAction !== null) return modeAction;

  return globalAction;
}

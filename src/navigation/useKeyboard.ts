// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef } from "react";
import { resolveKeyAction } from "./keys";
import type { KeyContext, KeyInput, ReaderAction } from "./keys";

/** Composite controls and progress segments that handle navigation keys themselves. */
const KEY_OWNED_SELECTOR = [
  "[role='slider']",
  "[role='tab']",
  "[role='textbox']",
  "[role='combobox']",
  "[role='spinbutton']",
  ".kx-progress",
].join(", ");

/** Controls activated with Space or Enter, without owning reader navigation keys. */
const ACTIVATION_SELECTOR = "button, a[href], [role='button']";

/** Keys that focused controls use for activation, navigation or scrolling. */
const CONTROL_KEYS = new Set([
  " ",
  "Enter",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

function controlOwnsKey(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(KEY_OWNED_SELECTOR) !== null) return true;
  return (key === " " || key === "Enter") && target.closest(ACTIVATION_SELECTOR) !== null;
}

/**
 * Options for {@link useKeyboard}.
 *
 * @example
 * ```tsx
 * useKeyboard({ context, onAction: handleAction });
 * ```
 */
export interface UseKeyboardOptions {
  /** Mode, direction and panel state that change what a key means. */
  context: KeyContext;
  /** Called with the resolved action; `repeat` is true for held keys. */
  onAction: (action: ReaderAction, meta: { repeat: boolean }) => void;
  /** Whether the window listener is active; defaults to true. */
  enabled?: boolean | undefined;
  /**
   * Whether Escape is meaningful even without an open panel, such as while the
   * reader is fullscreen. Never swallows Escape when both are false.
   */
  escapeEnabled?: boolean | undefined;
}

function keyInput(event: KeyboardEvent): KeyInput {
  const target = event.target;
  const input: KeyInput = {
    key: event.key,
    metaKey: event.metaKey,
    ctrlKey: event.ctrlKey,
    altKey: event.altKey,
    shiftKey: event.shiftKey,
  };
  if (target instanceof Element) input.targetTag = target.tagName;
  if (target instanceof HTMLElement) input.isContentEditable = target.isContentEditable;
  return input;
}

/**
 * Attach a window `keydown` listener that resolves reader shortcuts through
 * {@link resolveKeyAction}. Events from form fields and modifier chords are
 * ignored by the resolver; controls keep the keys they own, while buttons and
 * links retain activation keys and let reader navigation keys through. Handled
 * keys call `preventDefault()` so Space never scrolls the page or re-activates a
 * focused control. Escape is special-cased before the control check so a select
 * or checkbox inside an open panel cannot swallow it; otherwise it stays with
 * the host unless `escapeEnabled` is set.
 *
 * @example
 * ```tsx
 * useKeyboard({
 *   context: { mode: settings.mode, direction: settings.direction, panelOpen: panel !== null },
 *   onAction: handleAction,
 * });
 * ```
 */
export function useKeyboard({
  context,
  onAction,
  enabled = true,
  escapeEnabled = false,
}: UseKeyboardOptions): void {
  const contextRef = useRef(context);
  contextRef.current = context;
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const escapeEnabledRef = useRef(escapeEnabled);
  escapeEnabledRef.current = escapeEnabled;

  useEffect(() => {
    if (!enabled) return undefined;

    const handler = (event: KeyboardEvent) => {
      const current = contextRef.current;
      // Escape belongs to an open panel or fullscreen even when focus is inside
      // a select, checkbox or range; most form controls keep it to themselves.
      if (event.key === "Escape" && (current.panelOpen || escapeEnabledRef.current)) {
        event.preventDefault();
        onActionRef.current({ type: "escape" }, { repeat: event.repeat });
        return;
      }
      // Escape is only ours when it can close a panel or leave fullscreen;
      // never swallow it otherwise.
      if (event.key === "Escape") return;
      // Controls keep the keys they own; buttons leave arrows to the reader.
      if (CONTROL_KEYS.has(event.key) && controlOwnsKey(event.target, event.key)) return;

      const action = resolveKeyAction(keyInput(event), current);
      if (action === null) return;
      event.preventDefault();
      onActionRef.current(action, { repeat: event.repeat });
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled]);
}

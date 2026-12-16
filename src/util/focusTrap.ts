// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef } from "react";
import type { RefObject } from "react";

/**
 * Elements that can receive keyboard focus inside a trapped panel. Elements
 * removed from the tab order with `tabindex="-1"` are deliberately excluded so
 * a click-catching scrim never becomes the initial focus target.
 */
const FOCUSABLE_SELECTOR = [
  "a[href]:not([tabindex='-1'])",
  "button:not([disabled]):not([tabindex='-1'])",
  "input:not([disabled]):not([tabindex='-1'])",
  "select:not([disabled]):not([tabindex='-1'])",
  "textarea:not([disabled]):not([tabindex='-1'])",
  "summary:not([tabindex='-1'])",
  "[contenteditable='true']:not([tabindex='-1'])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

function focusableChildren(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
}

function focusInitialElement(container: HTMLElement): void {
  const [first] = focusableChildren(container);
  // A panel that is still sliding in sits partly outside the reader, so a plain
  // focus() scrolls the overflow-hidden reader root to reveal it and nudges the
  // stage for a frame. The panel is always fully visible once it lands.
  (first ?? container).focus({ preventScroll: true });
}

/**
 * Move focus to the first focusable descendant of `container`, falling back to
 * the container itself. Used when a lazy panel body replaces its fallback so
 * focus does not fall back to `document.body`.
 */
export function focusFirstWithin(container: HTMLElement): void {
  focusInitialElement(container);
}

/** Optional restoration policy for {@link useFocusTrap}. */
export interface FocusTrapOptions {
  /**
   * Element to focus on release when the previously focused element is
   * detached, missing, or rejected by `shouldRestore`.
   */
  fallbackRef?: RefObject<HTMLElement | null> | undefined;
  /**
   * Decides whether focus should return to the element that held focus before
   * activation. Returning `false` redirects focus to `fallbackRef`.
   */
  shouldRestore?: ((element: HTMLElement) => boolean) | undefined;
}

/**
 * Keep keyboard focus inside a panel while it is open.
 *
 * When `active` becomes true the hook remembers the currently focused element,
 * focuses the first focusable descendant (or the container itself when it has
 * `tabIndex={-1}` and no focusable children), and wraps Tab / Shift+Tab at the
 * edges. On deactivation or unmount focus returns to the remembered element
 * when it is still connected and allowed by `shouldRestore`, otherwise to
 * `fallbackRef`.
 *
 * @example
 * ```tsx
 * const layerRef = useRef<HTMLDivElement | null>(null);
 * useFocusTrap(layerRef, panel !== null, { fallbackRef: rootRef });
 *
 * <div ref={layerRef} tabIndex={-1}>{...}</div>
 * ```
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  options?: FocusTrapOptions,
): void {
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const wasActiveRef = useRef(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // Snapshot during render, before any child effect (such as a lazy panel's
  // focus anchor) can move focus. Capturing inside the effect would otherwise
  // remember a control inside the panel when the body resolves in the same
  // commit that opens it.
  if (active && !wasActiveRef.current) {
    previouslyFocusedRef.current =
      typeof document !== "undefined" && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }
  wasActiveRef.current = active;

  useEffect(() => {
    if (!active) return undefined;

    const container = ref.current;
    if (container === null || typeof document === "undefined") return undefined;

    focusInitialElement(container);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;

      const focusable = focusableChildren(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable.at(-1);
      if (first === undefined || last === undefined) return;

      const activeElement = document.activeElement;
      const outside = activeElement === null || !container.contains(activeElement);
      const atContainer = activeElement === container;

      if (event.shiftKey) {
        if (outside || atContainer || activeElement === first) {
          event.preventDefault();
          last.focus();
        }
        return;
      }

      if (outside || atContainer || activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    container.addEventListener("keydown", handleKeyDown);
    return () => {
      container.removeEventListener("keydown", handleKeyDown);
      const previous = previouslyFocusedRef.current;
      const { fallbackRef, shouldRestore } = optionsRef.current ?? {};
      const restorePrevious =
        previous !== null &&
        previous.isConnected &&
        (shouldRestore === undefined || shouldRestore(previous));
      const target = restorePrevious ? previous : (fallbackRef?.current ?? null);
      target?.focus({ preventScroll: true });
    };
  }, [active, ref]);
}

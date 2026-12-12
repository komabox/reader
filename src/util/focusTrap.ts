// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { type RefObject, useEffect } from "react";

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
  (first ?? container).focus();
}

/**
 * Keep keyboard focus inside a panel while it is open.
 *
 * When `active` becomes true the hook remembers the currently focused element,
 * focuses the first focusable descendant (or the container itself when it has
 * `tabIndex={-1}` and no focusable children), and wraps Tab / Shift+Tab at the
 * edges. On deactivation or unmount focus returns to the remembered element
 * when it is still in the document.
 *
 * @example
 * ```tsx
 * const layerRef = useRef<HTMLDivElement | null>(null);
 * useFocusTrap(layerRef, panel !== null);
 *
 * <div ref={layerRef} tabIndex={-1}>{...}</div>
 * ```
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;

    const container = ref.current;
    if (container === null || typeof document === "undefined") return undefined;

    const previouslyFocused = document.activeElement;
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
      const last = focusable[focusable.length - 1];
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
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [active, ref]);
}

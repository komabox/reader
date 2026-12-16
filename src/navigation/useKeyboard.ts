// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef } from "react";
import { resolveKeyAction } from "./keys";
import type { KeyContext, KeyInput, KeyTargetOwnership, ReaderAction } from "./keys";

/** Composite ARIA controls that handle navigation keys themselves. */
const NAVIGATION_OWNED_SELECTOR =
  "[role=slider],[role=tab],[role=textbox],[role=combobox],[role=spinbutton]";

/** Buttons and links that own Space activation but not navigation keys. */
const ACTIVATION_SELECTOR = "button,a[href],[role=button]";

function classifyTarget(
  target: EventTarget | null,
  targetOwnsNavigation?: (target: Element) => boolean,
): KeyTargetOwnership | undefined {
  if (!(target instanceof Element)) return undefined;
  if (target.closest(NAVIGATION_OWNED_SELECTOR) !== null || targetOwnsNavigation?.(target)) {
    return "navigation";
  }
  if (target.closest(ACTIVATION_SELECTOR) !== null) return "activation";
  return undefined;
}

function keyInput(
  event: KeyboardEvent,
  targetOwnsNavigation?: (target: Element) => boolean,
): KeyInput {
  const target = event.target;
  const input: KeyInput = {
    key: event.key,
    metaKey: event.metaKey,
    ctrlKey: event.ctrlKey,
    altKey: event.altKey,
    shiftKey: event.shiftKey,
    targetOwns: classifyTarget(target, targetOwnsNavigation),
  };
  if (target instanceof Element) input.targetTag = target.tagName;
  if (target instanceof HTMLElement) input.isContentEditable = target.isContentEditable;
  return input;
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
  /** Mode, direction, panel and Escape state that change what a key means. */
  context: KeyContext;
  /** Called with the resolved action; `repeat` is true for held keys. */
  onAction: (action: ReaderAction, meta: { repeat: boolean }) => void;
  /** Whether the window listener is active; defaults to true. */
  enabled?: boolean | undefined;
  /**
   * Optional predicate marking domain-specific composite controls (such as a
   * progress track) that own navigation keys when focused.
   */
  targetOwnsNavigation?: ((target: Element) => boolean) | undefined;
}

/**
 * Attach a window `keydown` listener that classifies DOM event targets and
 * delegates every shortcut decision to {@link resolveKeyAction}. Handled keys
 * call `preventDefault()` so Space never scrolls the page or re-activates a
 * focused control.
 *
 * @example
 * ```tsx
 * useKeyboard({
 *   context: { mode: settings.mode, direction: settings.direction, panel, escapeEnabled: fullscreen },
 *   onAction: handleAction,
 * });
 * ```
 */
export function useKeyboard({
  context,
  onAction,
  enabled = true,
  targetOwnsNavigation,
}: UseKeyboardOptions): void {
  const contextRef = useRef(context);
  contextRef.current = context;
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const targetOwnsNavigationRef = useRef(targetOwnsNavigation);
  targetOwnsNavigationRef.current = targetOwnsNavigation;

  useEffect(() => {
    if (!enabled) return undefined;

    const handler = (event: KeyboardEvent) => {
      const action = resolveKeyAction(
        keyInput(event, targetOwnsNavigationRef.current),
        contextRef.current,
      );
      if (action === null) return;
      event.preventDefault();
      onActionRef.current(action, { repeat: event.repeat });
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled]);
}

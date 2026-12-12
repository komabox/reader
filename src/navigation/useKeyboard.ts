// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect, useRef } from "react";
import { type KeyContext, type KeyInput, type ReaderAction, resolveKeyAction } from "./keys";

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
 * ignored by the resolver; handled keys call `preventDefault()` so Space never
 * scrolls the page or re-activates a focused control.
 *
 * @example
 * ```tsx
 * useKeyboard({
 *   context: { mode: settings.mode, direction: settings.direction, panelOpen: panel !== null },
 *   onAction: handleAction,
 * });
 * ```
 */
export function useKeyboard({ context, onAction, enabled = true }: UseKeyboardOptions): void {
  const contextRef = useRef(context);
  contextRef.current = context;
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    if (!enabled) return undefined;

    const handler = (event: KeyboardEvent) => {
      const action = resolveKeyAction(keyInput(event), contextRef.current);
      if (action === null) return;
      event.preventDefault();
      onActionRef.current(action, { repeat: event.repeat });
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [enabled]);
}

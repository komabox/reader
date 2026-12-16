// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { exitFullscreen, isElementFullscreen, requestFullscreen } from "../util/fullscreen";
import { requestRotationLock, unlockRotation } from "../util/rotationLock";

/** Options for {@link useViewportLock}. */
export interface UseViewportLockOptions {
  /** Reader root element that serves as the fullscreen target. */
  rootRef: RefObject<HTMLDivElement | null>;
  /** Whether the user enabled orientation lock and the browser exposes it. */
  rotationEnabled: boolean;
  /** Localized prefix shown when an orientation lock request fails. */
  rotationLockFailedMessage: string;
}

/** Viewport fullscreen and rotation-lock state returned by {@link useViewportLock}. */
export interface ViewportLockController {
  /** Whether native or viewport-fallback fullscreen is active for this reader. */
  fullscreen: boolean;
  /** Whether the fixed viewport-filling fallback is active (e.g. iOS WebKit). */
  fallbackFullscreen: boolean;
  /** Inline error message when orientation locking fails, or `null`. */
  rotationError: string | null;
  /** Toggle fullscreen for `rootRef`, falling back to viewport layer if rejected. */
  toggleFullscreen: () => void;
  /**
   * Exit this reader's native or fallback fullscreen. Returns `true` when
   * fullscreen was active and exited, leaving host fullscreen untouched.
   */
  exitFullscreen: () => boolean;
}

/**
 * Own fullscreen state (native + iOS WebKit viewport fallback) and D12
 * two-step fullscreen-then-rotation-lock choreography for a reader instance.
 */
export function useViewportLock({
  rootRef,
  rotationEnabled,
  rotationLockFailedMessage,
}: UseViewportLockOptions): ViewportLockController {
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [rotationError, setRotationError] = useState<string | null>(null);

  const fullscreen = nativeFullscreen || fallbackFullscreen;
  const rotationMessageRef = useRef(rotationLockFailedMessage);
  rotationMessageRef.current = rotationLockFailedMessage;
  const rotationWasEnabledRef = useRef(false);

  // Fullscreen state mirrors the browser rather than only our own request, so
  // Escape and the rail icon stay correct when the host or browser changes it.
  // A host video or another reader using fullscreen does not count for us.
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const sync = () => {
      const active = isElementFullscreen(rootRef.current);
      setNativeFullscreen(active);
      if (active) setFallbackFullscreen(false);
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [rootRef]);

  // D12: locking rotation is a two-step request (fullscreen first on browsers
  // that require it). Failures keep the setting on but surface inline. Leaving
  // fullscreen, turning the setting off, or unmounting releases the lock; a
  // later fullscreen entry re-applies it.
  useEffect(() => {
    const wasEnabled = rotationWasEnabledRef.current;
    rotationWasEnabledRef.current = rotationEnabled;

    if (!rotationEnabled) {
      setRotationError(null);
      if (wasEnabled) unlockRotation();
      return undefined;
    }

    let cancelled = false;
    const lock = async () => {
      const orientation = typeof screen === "undefined" ? undefined : screen.orientation;
      const mode =
        orientation?.type !== undefined && orientation.type.length > 0
          ? orientation.type
          : "portrait";
      const result = await requestRotationLock(mode);
      if (cancelled) return;
      setRotationError(result.ok ? null : `${rotationMessageRef.current}: ${result.reason}`);
    };

    if (!fullscreen) {
      // Releasing on exit is deliberate: Escape must be able to leave
      // fullscreen without immediately locking and re-entering it.
      unlockRotation();
      if (wasEnabled) {
        setRotationError(null);
        return undefined;
      }
      const enterAndLock = async () => {
        if (rootRef.current !== null) await requestFullscreen(rootRef.current);
        if (cancelled) return;
        // When fullscreen was accepted the branch below owns the lock, so the
        // request is not issued twice.
        if (isElementFullscreen(rootRef.current)) return;
        await lock();
      };
      void enterAndLock();
      return () => {
        cancelled = true;
        unlockRotation();
      };
    }

    void lock();
    return () => {
      cancelled = true;
      unlockRotation();
    };
  }, [fullscreen, rootRef, rotationEnabled]);

  const toggleFullscreen = useCallback(() => {
    void (async () => {
      if (isElementFullscreen(rootRef.current)) {
        await exitFullscreen();
        setNativeFullscreen(isElementFullscreen(rootRef.current));
        return;
      }
      if (fallbackFullscreen) {
        setFallbackFullscreen(false);
        return;
      }
      if (rootRef.current === null) return;
      const accepted = await requestFullscreen(rootRef.current);
      if (accepted) {
        setNativeFullscreen(isElementFullscreen(rootRef.current));
      } else {
        // iPhone WebKit (Safari and every iOS browser) does not implement
        // Element.requestFullscreen for arbitrary elements. Fall back to a
        // fixed, viewport-filling layer so the control still does something.
        setFallbackFullscreen(true);
      }
    })();
  }, [fallbackFullscreen, rootRef]);

  const exitReaderFullscreen = useCallback((): boolean => {
    if (isElementFullscreen(rootRef.current)) {
      void exitFullscreen();
      return true;
    }
    if (fallbackFullscreen) {
      setFallbackFullscreen(false);
      return true;
    }
    return false;
  }, [fallbackFullscreen, rootRef]);

  return {
    fullscreen,
    fallbackFullscreen,
    rotationError,
    toggleFullscreen,
    exitFullscreen: exitReaderFullscreen,
  };
}

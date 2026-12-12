// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useSyncExternalStore } from "react";

function subscribeVisibility(onStoreChange: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  document.addEventListener("visibilitychange", onStoreChange);
  return () => document.removeEventListener("visibilitychange", onStoreChange);
}

function getHidden(): boolean {
  return typeof document === "undefined" ? false : document.hidden;
}

function getServerHidden(): boolean {
  return false;
}

function subscribeOnline(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

function getOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function getServerOnline(): boolean {
  return true;
}

/**
 * Whether the document is currently hidden. Always `false` during SSR.
 *
 * @example
 * ```tsx
 * const hidden = useDocumentVisibility();
 * useEffect(() => (hidden ? tracker.pause(Date.now()) : tracker.resume(Date.now())), [hidden]);
 * ```
 */
export function useDocumentVisibility(): boolean {
  return useSyncExternalStore(subscribeVisibility, getHidden, getServerHidden);
}

/**
 * Whether the browser reports a network connection. Assumes `true` during SSR.
 *
 * @example
 * ```tsx
 * const online = useOnlineStatus();
 * useEffect(() => { if (online) tracker.tick(Date.now()); }, [online]);
 * ```
 */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeOnline, getOnline, getServerOnline);
}

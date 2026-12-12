// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Enter fullscreen for an element when the browser supports it.
 *
 * Returns `true` when the request was accepted. Unsupported browsers and
 * rejected requests return `false` instead of throwing, so callers can keep the
 * reader usable without exception handling.
 *
 * @example
 * ```ts
 * await requestFullscreen(rootElement);
 * ```
 */
export async function requestFullscreen(element: Element): Promise<boolean> {
  const target = element as Element & {
    requestFullscreen?: (() => Promise<void>) | undefined;
  };
  if (typeof target.requestFullscreen !== "function") return false;

  try {
    await target.requestFullscreen();
    return true;
  } catch {
    return false;
  }
}

/**
 * Leave fullscreen when the browser supports it.
 *
 * Unsupported browsers and rejected exits are deliberately swallowed; exiting
 * fullscreen is best-effort.
 *
 * @example
 * ```ts
 * await exitFullscreen();
 * ```
 */
export async function exitFullscreen(): Promise<void> {
  if (typeof document === "undefined") return;
  if (typeof document.exitFullscreen !== "function") return;

  try {
    await document.exitFullscreen();
  } catch {
    // The browser refused to leave fullscreen; nothing useful to report.
  }
}

/**
 * Whether the document is currently presenting any fullscreen element.
 *
 * Fullscreen is document-wide, so this is also true for a host video or another
 * embedded reader. Embedders that need their own state should compare
 * `document.fullscreenElement` with their root element instead.
 *
 * @example
 * ```ts
 * if (isFullscreen()) await exitFullscreen();
 * ```
 */
export function isFullscreen(): boolean {
  if (typeof document === "undefined") return false;
  return document.fullscreenElement !== null && document.fullscreenElement !== undefined;
}

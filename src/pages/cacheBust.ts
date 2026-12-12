// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Append a `retry` query parameter so retried page requests bypass caches,
 * keeping any existing query and the hash fragment last.
 *
 * @example
 * ```ts
 * cacheBustUrl("/p/1.jpg", 1); // "/p/1.jpg?retry=1"
 * cacheBustUrl("/p/1.jpg?a=b#frag", 2); // "/p/1.jpg?a=b&retry=2#frag"
 * cacheBustUrl("/p/1.jpg", 0); // "/p/1.jpg"
 * ```
 */
export function cacheBustUrl(url: string, attempt: number): string {
  if (url === "" || attempt === 0) return url;

  const hashIndex = url.indexOf("#");
  const base = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const hash = hashIndex === -1 ? "" : url.slice(hashIndex);

  const separator = !base.includes("?") ? "?" : base.endsWith("?") || base.endsWith("&") ? "" : "&";
  return `${base}${separator}retry=${attempt}${hash}`;
}

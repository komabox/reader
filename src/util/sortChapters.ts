// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ChapterRef } from "../types";

/** Chapter panel sort direction. `"newest"` shows the highest chapter first. */
export type ChapterSort = "newest" | "oldest";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Return a new chapter list ordered by host-defined `order` (when present) or
 * chapter `number`.
 *
 * Uses numeric-aware comparison so `"2"` sorts before `"10"` and decimal
 * numbers keep their value. Missing keys sort last in both directions, and
 * equal keys keep the host's order, so scanlator variants stay grouped.
 *
 * @example
 * ```ts
 * sortChapters([{ id: "c1", number: 1 }, { id: "c2", number: 2 }], "newest");
 * // [{ id: "c2", number: 2 }, { id: "c1", number: 1 }]
 * ```
 */
export function sortChapters(refs: readonly ChapterRef[], sort: ChapterSort): ChapterRef[] {
  const direction = sort === "newest" ? -1 : 1;
  return [...refs].sort((a, b) => {
    const aKey = a.order ?? a.number;
    const bKey = b.order ?? b.number;
    // A chapter without a sort key has no reliable position; keep it last.
    if (aKey === undefined || bKey === undefined) {
      if (aKey === bKey) return 0;
      return aKey === undefined ? 1 : -1;
    }
    return direction * collator.compare(String(aKey), String(bKey));
  });
}

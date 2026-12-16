// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/** Parse the 0-based page index from a `.kx-strip-page` element's 1-based `data-page`. */
export function stripPageIndex(target: Element): number | null {
  if (!(target instanceof HTMLElement)) return null;
  const pageNumber = Number(target.dataset.page);
  return Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber - 1 : null;
}

/**
 * Run a programmatic strip move with CSS `scroll-behavior` forced to `auto`.
 *
 * The strip stylesheet enables smooth scrolling for user navigation, which
 * would otherwise animate instant jumps and resize re-anchoring.
 */
export function withInstantScroll<T>(container: HTMLElement, run: () => T): T {
  const previous = container.style.scrollBehavior;
  container.style.scrollBehavior = "auto";
  try {
    return run();
  } finally {
    container.style.scrollBehavior = previous;
  }
}

/** Find the reserved page box for a 0-based page index. */
export function findStripPage(container: HTMLElement, pageIndex: number): HTMLElement | null {
  return container.querySelector<HTMLElement>(`.kx-strip-page[data-page="${pageIndex + 1}"]`);
}

/** Scroll a container, falling back to `scrollTop` where `scrollTo` is absent. */
export function scrollContainerTo(
  container: HTMLElement,
  top: number,
  behavior: ScrollBehavior,
): void {
  if (typeof container.scrollTo === "function") {
    container.scrollTo({ top, behavior });
    return;
  }
  container.scrollTop = top;
}

/** Start a 0-based strip page at the top of the viewport immediately. */
export function startPageAtTop(container: HTMLElement, pageIndex: number): boolean {
  const target = findStripPage(container, pageIndex);
  if (target === null) return false;
  return withInstantScroll(container, () => {
    if (typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "instant", block: "start" });
      return true;
    }
    container.scrollTop = target.offsetTop;
    return true;
  });
}

/** Center a 0-based strip page in the viewport immediately, clamped to its scroll range. */
export function centerPageInStrip(container: HTMLElement, pageIndex: number): boolean {
  const target = findStripPage(container, pageIndex);
  if (target === null) return false;
  const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
  const top = target.offsetTop + target.offsetHeight / 2 - container.clientHeight / 2;
  const nextTop = Math.max(0, Math.min(maxTop, top));
  withInstantScroll(container, () => scrollContainerTo(container, nextTop, "instant"));
  return true;
}

/**
 * Find the 0-based page index covering (or closest to) the strip viewport's
 * vertical center. Width changes anchor on this page instead of the topmost
 * intersecting page, which may be a previous image peeking in above.
 */
export function pageIndexAtViewportCenter(container: HTMLElement): number | null {
  const center = container.scrollTop + container.clientHeight / 2;
  let nearestIndex: number | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const element of container.querySelectorAll<HTMLElement>(".kx-strip-page")) {
    const index = stripPageIndex(element);
    if (index === null) continue;
    const top = element.offsetTop;
    const bottom = top + element.offsetHeight;
    if (center >= top && center <= bottom) return index;
    const distance = center < top ? top - center : center - bottom;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestIndex = index;
    }
  }
  return nearestIndex;
}

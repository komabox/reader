// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/** Load lifecycle for a single page. */
export type PageLoadState = "idle" | "loading" | "loaded" | "error" | "stalled";

/** Called whenever a page moves to a different state. */
export type PageLoadListener = (page: number, state: PageLoadState, attempt: number) => void;

export interface PageLoadTrackerOptions {
  /** Time a page may stay loading before {@link PageLoadTracker.tick} marks it stalled. */
  watchdogMs?: number;
  onChange?: PageLoadListener;
}

interface PageEntry {
  state: PageLoadState;
  /** Clock time at which the current loading attempt began, already shifted by pauses. */
  startedAt: number;
  attempt: number;
}

const DEFAULT_WATCHDOG_MS = 10_000;

/**
 * Pure, clock-injected page load state machine.
 *
 * Every method takes the current time so the tracker never schedules timers or
 * reads the clock itself; hosts call {@link PageLoadTracker.tick} from their own
 * interval, pause it while the tab is hidden, and resume when it returns.
 *
 * @example
 * ```ts
 * const tracker = new PageLoadTracker({ onChange: (page, state) => render(page, state) });
 * tracker.start(0, performance.now());
 * tracker.tick(performance.now()); // marks page 0 stalled after the watchdog
 * ```
 */
export class PageLoadTracker {
  readonly #watchdogMs: number;
  readonly #onChange: PageLoadListener | undefined;
  readonly #entries = new Map<number, PageEntry>();
  #pausedAt: number | null = null;

  constructor({ watchdogMs = DEFAULT_WATCHDOG_MS, onChange }: PageLoadTrackerOptions = {}) {
    this.#watchdogMs = watchdogMs;
    this.#onChange = onChange;
  }

  /** Begin (or restart) loading a page. Unknown pages start at attempt 0. */
  start(page: number, now: number): void {
    const attempt = this.#entries.get(page)?.attempt ?? 0;
    this.#transition(page, "loading", now, attempt);
  }

  /** Mark a page as successfully rendered. */
  loaded(page: number, now: number): void {
    const attempt = this.#entries.get(page)?.attempt ?? 0;
    this.#transition(page, "loaded", now, attempt);
  }

  /** Mark a page request as failed. */
  failed(page: number, now: number): void {
    const attempt = this.#entries.get(page)?.attempt ?? 0;
    this.#transition(page, "error", now, attempt);
  }

  /**
   * Mark a page as stalled without waiting for the watchdog, such as when the
   * browser reports that the device is offline.
   */
  stall(page: number, now: number): void {
    const attempt = this.#entries.get(page)?.attempt ?? 0;
    this.#transition(page, "stalled", now, attempt);
  }

  /**
   * Stamp out pages that have been loading longer than the watchdog. Returns
   * immediately while paused; finished pages are never revisited.
   */
  tick(now: number): void {
    if (this.#pausedAt !== null) return;

    for (const [page, entry] of this.#entries) {
      if (entry.state !== "loading") continue;
      if (now - entry.startedAt <= this.#watchdogMs) continue;
      this.#transition(page, "stalled", now, entry.attempt);
    }
  }

  /** Freeze every page deadline, typically while the document is hidden. */
  pause(now: number): void {
    if (this.#pausedAt !== null) return;
    this.#pausedAt = now;
  }

  /** Shift every deadline by the paused duration so no page ages while hidden. */
  resume(now: number): void {
    if (this.#pausedAt === null) return;
    const pausedFor = now - this.#pausedAt;
    this.#pausedAt = null;
    for (const entry of this.#entries.values()) {
      entry.startedAt += pausedFor;
    }
  }

  /** Increment the attempt counter and restart loading. Returns the new attempt. */
  retry(page: number, now: number): number {
    const attempt = (this.#entries.get(page)?.attempt ?? 0) + 1;
    this.#transition(page, "loading", now, attempt);
    return attempt;
  }

  /** Attempt count for a page; 0 for pages that have never loaded. */
  attempt(page: number): number {
    return this.#entries.get(page)?.attempt ?? 0;
  }

  /** Current state for a page; `"idle"` for unknown pages. */
  state(page: number): PageLoadState {
    return this.#entries.get(page)?.state ?? "idle";
  }

  /** A snapshot copy of every known page and its state. */
  snapshot(): Map<number, PageLoadState> {
    const states = new Map<number, PageLoadState>();
    for (const [page, entry] of this.#entries) states.set(page, entry.state);
    return states;
  }

  #transition(page: number, state: PageLoadState, startedAt: number, attempt: number): void {
    const previous = this.#entries.get(page);
    this.#entries.set(page, { state, startedAt, attempt });
    if (previous?.state === state) return;
    this.#onChange?.(page, state, attempt);
  }
}

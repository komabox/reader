// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

/**
 * Version tag persisted with reader settings; bump when the stored shape changes.
 *
 * @example
 * ```ts
 * const version: typeof SETTINGS_VERSION = SETTINGS_VERSION;
 * ```
 */
export const SETTINGS_VERSION = 1 as const;

/**
 * Coarse device class used to choose setting defaults.
 *
 * @example
 * ```ts
 * const device: DeviceClass = "phone";
 * ```
 */
export type DeviceClass = "desktop" | "phone";

/**
 * Platform capabilities that gate optional settings controls.
 *
 * @example
 * ```ts
 * const caps: SettingsCaps = { rotationLock: true, coarsePointer: false };
 * ```
 */
export interface SettingsCaps {
  /** Whether the browser exposes `screen.orientation.lock()`. */
  rotationLock: boolean;
  /** Whether the primary pointer is coarse (touch-first devices). */
  coarsePointer: boolean;
}

/**
 * Reading layout: one page, a two-page spread, or a continuous strip.
 *
 * @example
 * ```ts
 * const mode: ReadingMode = "double";
 * ```
 */
export type ReadingMode = "single" | "double" | "strip";

/**
 * Page progression direction for paged layouts.
 *
 * @example
 * ```ts
 * const direction: PageDirection = "rtl";
 * ```
 */
export type PageDirection = "ltr" | "rtl";

/**
 * How a page image fits inside a paged view.
 *
 * @example
 * ```ts
 * const size: PagedImageSize = "fit-screen";
 * ```
 */
export type PagedImageSize = "fit-screen" | "fit-width" | "original";

/**
 * How a page image fits inside the long-strip view.
 *
 * @example
 * ```ts
 * const size: StripImageSize = "fit-height";
 * ```
 */
export type StripImageSize = "fit-width" | "fit-height" | "original";

/**
 * Auto-scroll behaviour: continuous scrolling or discrete steps.
 *
 * @example
 * ```ts
 * const style: AutoScrollStyle = "continuous";
 * ```
 */
export type AutoScrollStyle = "continuous" | "step";

/**
 * What a discrete auto-scroll step advances.
 *
 * @example
 * ```ts
 * const unit: StepUnit = "page";
 * ```
 */
export type StepUnit = "scroll" | "page";

/**
 * Unit used by manual scroll-step controls.
 *
 * @example
 * ```ts
 * const unit: ScrollStepUnit = "percent";
 * ```
 */
export type ScrollStepUnit = "percent" | "pixels";

/**
 * Scroll animation style for programmatic scrolling.
 *
 * @example
 * ```ts
 * const style: ScrollStyle = "smooth";
 * ```
 */
export type ScrollStyle = "smooth" | "instant";

/**
 * Where the progress bar is rendered, or `"off"` to hide it.
 *
 * @example
 * ```ts
 * const position: ProgressBarPosition = "left";
 * ```
 */
export type ProgressBarPosition = "left" | "top" | "right" | "bottom" | "off";

/**
 * Auto-scroll configuration shared by the continuous and step modes.
 *
 * @example
 * ```ts
 * const autoScroll: AutoScrollSettings = {
 *   style: "continuous",
 *   speed: 120,
 *   stepUnit: "scroll",
 *   scrollStepPercent: 80,
 *   interval: 4,
 *   pageTurnInterval: 10,
 * };
 * ```
 */
export interface AutoScrollSettings {
  style: AutoScrollStyle;
  /** Scroll speed in pixels per second; normalized to 20..500. */
  speed: number;
  stepUnit: StepUnit;
  /** Scroll step size as a percentage; normalized to 10..100. */
  scrollStepPercent: number;
  /** Seconds between step advances; normalized to 1..30. */
  interval: number;
  /** Seconds between automatic page turns; normalized to 1..60. */
  pageTurnInterval: number;
}

/**
 * Complete, normalized reader settings persisted by the component.
 *
 * @example
 * ```ts
 * const settings: ReaderSettings = {
 *   version: SETTINGS_VERSION,
 *   mode: "double",
 *   direction: "ltr",
 *   gap: 0,
 *   offsetDoublePage: false,
 *   pageTurnAnimation: true,
 *   pagedImageSize: "fit-screen",
 *   stripImageSize: "fit-width",
 *   stripWidth: 70,
 *   stretchSmallImages: false,
 *   autoScroll: {
 *     style: "continuous",
 *     speed: 120,
 *     stepUnit: "scroll",
 *     scrollStepPercent: 80,
 *     interval: 4,
 *     pageTurnInterval: 10,
 *   },
 *   lockRotation: false,
 *   progressBar: "left",
 *   scrollStep: { unit: "percent", percent: 80, pixels: 600 },
 *   scrollStyle: "smooth",
 *   zoom: 1,
 * };
 * ```
 */
export interface ReaderSettings {
  version: typeof SETTINGS_VERSION;
  mode: ReadingMode;
  direction: PageDirection;
  /** Gap between pages in pixels; normalized to 0..32. */
  gap: number;
  offsetDoublePage: boolean;
  /** Slide horizontally between spreads on a paged turn. */
  pageTurnAnimation: boolean;
  pagedImageSize: PagedImageSize;
  stripImageSize: StripImageSize;
  /** Long-strip width as a percentage; normalized to 10..100 in steps of 5. */
  stripWidth: number;
  stretchSmallImages: boolean;
  autoScroll: AutoScrollSettings;
  lockRotation: boolean;
  progressBar: ProgressBarPosition;
  scrollStep: { unit: ScrollStepUnit; percent: number; pixels: number };
  scrollStyle: ScrollStyle;
  /** Reserved for a future zoom feature; always `1` for now (D14). */
  zoom: number;
}

/**
 * User-visible copy. Every string is host-overridable via `ReaderProps.messages`.
 *
 * @example
 * ```ts
 * const messages: Partial<ReaderMessages> = { retry: "Try again" };
 * ```
 */
export interface ReaderMessages {
  /** Accessible label for the reader region. */
  readerRegion: string;
  /** Template: `"Page {page} of {total}"`. */
  pageOf: string;
  /** Status copy while the chapter request is pending. */
  loading: string;
  /** Template: `"Loading page {page}"`. */
  loadingPage: string;
  /** Template: `"Page {page} couldn't load"`. */
  pageFailed: string;
  /** Template: `"Page {page} is taking too long"`. */
  pageStalled: string;
  retry: string;
  prevPage: string;
  nextPage: string;
  prevChapter: string;
  nextChapter: string;
  /** Short eyebrow label for the previous-chapter card. */
  prevChapterShort: string;
  /** Short eyebrow label for the next-chapter card. */
  nextChapterShort: string;
  settings: string;
  chapters: string;
  comments: string;
  /** Chapter panel search placeholder and accessible label. */
  searchChapters: string;
  /** Chapter panel sort button while newest-first order is active. */
  sortNewest: string;
  /** Chapter panel sort button while oldest-first order is active. */
  sortOldest: string;
  /** Chapter panel empty state when a search matches no chapters. */
  noChaptersMatch: string;
  /** Toolbar home action; only rendered when `onHome` or `homeHref` is supplied. */
  home: string;
  /** Toolbar book-details action; only rendered when `onBook` or `bookHref` is supplied. */
  book: string;
  fullscreen: string;
  exitFullscreen: string;
  close: string;
  endOfChapter: string;
  /** Template: `"Chapter {number}"`. */
  chapterNumber: string;
  /** Template: `"Ch. {number}: {name}"` for the top chapter selector. */
  chapterLabel: string;
  transferInProgress: string;
  play: string;
  pause: string;
  retryConnection: string;
  rotationLockFailed: string;
  /** Help dialog title and toolbar help-button accessible label. */
  help: string;
  /** Heading for the keyboard shortcuts section inside the Help dialog. */
  shortcuts: string;
  /** Template: `"Jump to page {page}"`. */
  jumpToPage: string;
  emptyChapter: string;
}

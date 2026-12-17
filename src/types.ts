// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { CSSProperties, MouseEvent, ReactNode } from "react";
import type { SettingsPanelLabels } from "./controls/SettingsPanel";
import type { ShortcutsSheetLabels } from "./controls/ShortcutsSheet";
import type { ReaderMessages, ReaderSettings } from "./settings/types";

export type { ReaderSettings } from "./settings/types";

/**
 * A single page of a chapter in reading order.
 *
 * @example
 * ```ts
 * const page: ReaderPage = { index: 0, name: "001.jpg", width: 1200, height: 1800 };
 * ```
 */
export interface ReaderPage {
  /** 0-based position in reading order. */
  index: number;
  /** Accessible name, usually the archive entry name. */
  name: string;
  /** Direct image URL; when omitted, {@link ReaderSource.resolvePageUrl} is used. */
  url?: string;
  /** Intrinsic width in pixels, when known. */
  width?: number;
  /** Intrinsic height in pixels, when known. */
  height?: number;
  /** Explicit landscape override; otherwise inferred from width/height (D5). */
  landscape?: boolean;
}

/**
 * Lightweight reference to a chapter, used for navigation.
 *
 * @example
 * ```ts
 * const chapter: ChapterRef = { id: "c2", number: 2, name: "Chapter 2" };
 * ```
 */
export interface ChapterRef {
  id: string;
  number?: string | number;
  /**
   * Optional host-defined sort position; higher sorts as newer in the chapter
   * panel. Takes precedence over `number` when present.
   */
  order?: string | number;
  name?: string;
  url?: string;
  /**
   * Optional rich content rendered in the chapter panel instead of the
   * `name`/`number`/`id` label, for example badges for volume or scanlator.
   * The label stays the button's accessible name, so keep `name` meaningful.
   * Content is not serializable; omit it when refs cross storage or workers.
   */
  content?: ReactNode;
}

/**
 * Progress of a chapter that is still being transferred by the host.
 *
 * @example
 * ```ts
 * const transfer: TransferStatus = { state: "downloading", progress: 0.5, speedBps: 2048 };
 * ```
 */
export interface TransferStatus {
  /** Source-defined state, e.g. `"downloading"`. */
  state: string;
  /** Completed fraction, 0..1. */
  progress: number;
  speedBps?: number;
  peers?: number;
  seeders?: number;
  message?: string;
}

/**
 * A loaded chapter and its pages.
 *
 * @example
 * ```ts
 * const chapter: ReaderChapter = { id: "c1", pages: [{ index: 0, name: "001.jpg" }] };
 * ```
 */
export interface ReaderChapter {
  id: string;
  number?: string | number;
  name?: string;
  volume?: string;
  pages: ReaderPage[];
  baseUrl?: string;
  url?: string;
  prev?: ChapterRef | null;
  next?: ChapterRef | null;
  /** `false` puts the reader into placeholder/transfer mode. */
  ready?: boolean;
  transfer?: TransferStatus;
}

/**
 * Data-source adapter the reader delegates all chapter and page access to.
 *
 * @example
 * ```ts
 * const source: ReaderSource = {
 *   loadChapter: async ({ chapterId }) => ({ id: chapterId ?? "c1", pages: [] }),
 *   resolvePageUrl: (page) => `/pages/${page.name}`,
 * };
 * ```
 */
export interface ReaderSource {
  loadChapter(req: { chapterId?: string; signal: AbortSignal }): Promise<ReaderChapter>;
  resolvePageUrl(page: ReaderPage, chapter: ReaderChapter): string;
  refreshChapter?(req: { chapterId?: string; signal: AbortSignal }): Promise<ReaderChapter>;
  fetchPage?(url: string, init: { signal: AbortSignal }): Promise<Blob>;
  loadChapterList?(signal: AbortSignal): Promise<ChapterRef[]>;
}

/**
 * Error reported through {@link ReaderProps.onError}.
 *
 * @example
 * ```ts
 * const error: ReaderError = { kind: "page", message: "Not found", page: 3 };
 * ```
 */
export interface ReaderError {
  kind: "chapter" | "page";
  message: string;
  page?: number;
  cause?: unknown;
}

/**
 * Minimal synchronous storage contract, compatible with `localStorage`.
 *
 * @example
 * ```ts
 * const storage: ReaderStorage = {
 *   getItem: (key) => localStorage.getItem(key),
 *   setItem: (key, value) => localStorage.setItem(key, value),
 * };
 * ```
 */
export interface ReaderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Host overrides for component copy that is not part of {@link ReaderMessages}.
 *
 * @example
 * ```tsx
 * const labels: ReaderLabels = {
 *   shortcuts: { headings: { context: "Contexte" } },
 *   settings: { groups: { Layout: "Disposition" }, fields: { mode: "Mode de lecture" } },
 * };
 * ```
 */
export interface ReaderLabels {
  /** Help dialog shortcut copy and Komabox Reader section copy. */
  shortcuts?: ShortcutsSheetLabels;
  /** Settings panel group, field and choice-option labels keyed by schema id. */
  settings?: SettingsPanelLabels;
}

/** Click event passed to host toolbar actions; call `preventDefault` to route in-app. */
export type ReaderHostActionEvent = MouseEvent<HTMLButtonElement | HTMLAnchorElement>;

/**
 * Props accepted by the `<Reader>` component.
 *
 * @example
 * ```tsx
 * function handlePageChange(page: number, chapter: ReaderChapter) {
 *   setProgress({ chapterId: chapter.id, page });
 * }
 *
 * <Reader
 *   source={source}
 *   initialChapterId="c1"
 *   theme="dark"
 *   onPageChange={handlePageChange}
 * />
 * ```
 */
export interface ReaderProps {
  source: ReaderSource;
  /** Controlled chapter id. */
  chapterId?: string;
  initialChapterId?: string;
  /** Controlled page, 0-based. */
  page?: number;
  initialPage?: number;
  /** Controlled settings; supplying them disables persistence. */
  settings?: Partial<ReaderSettings>;
  defaultSettings?: Partial<ReaderSettings>;
  onSettingsChange?: (next: ReaderSettings) => void;
  /** Storage for persisted settings; pass `null` to disable persistence. */
  storage?: ReaderStorage | null;
  storageKey?: string;
  /**
   * Fires when the reading page changes. Paged modes report the reading-order
   * first page of the current spread; strip mode reports the topmost visible
   * page. Not called for the initial page.
   */
  onPageChange?: (page: number, chapter: ReaderChapter) => void;
  onChapterRequest?: (chapter: ChapterRef, direction: "prev" | "next") => void;
  /** Adds a home action to the toolbar rail; omitted with `homeHref` hides it. */
  onHome?: (event: ReaderHostActionEvent) => void;
  /** Adds a home link to the toolbar rail; omitted with `onHome` hides it. */
  homeHref?: string;
  /** Adds a book-details action to the toolbar rail; omitted with `bookHref` hides it. */
  onBook?: (event: ReaderHostActionEvent) => void;
  /** Adds a book-details link to the toolbar rail; omitted with `onBook` hides it. */
  bookHref?: string;
  onError?: (error: ReaderError) => void;
  onNotify?: (message: string, level: "info" | "success" | "error") => void;
  /** Colour theme; defaults to `"dark"`. */
  theme?: "dark" | "light";
  messages?: Partial<ReaderMessages>;
  /**
   * Optional copy overrides for controls whose English copy lives outside
   * {@link ReaderMessages}. Every field is additive: omitted entries keep the
   * component defaults.
   */
  labels?: ReaderLabels;
  slots?: ReaderSlots;
  className?: string;
  style?: CSSProperties;
  /** Placeholder polling interval in milliseconds; defaults to 2500. */
  pollIntervalMs?: number;
  /** Page-load watchdog in milliseconds; defaults to 10000. */
  watchdogMs?: number;
  /** Number of spreads mounted on each side of the current one; defaults to 2 (D6). */
  mountWindow?: number;
}

/**
 * Host-rendered extension points around the reader chrome.
 *
 * @example
 * ```tsx
 * const slots: ReaderSlots = {
 *   header: <h1>My Manga</h1>,
 *   empty: <p>No pages yet.</p>,
 * };
 * ```
 */
export interface ReaderSlots {
  header?: ReactNode;
  toolbarExtra?: ReactNode;
  comments?: ReactNode;
  endCard?: (ctx: { chapter: ReaderChapter }) => ReactNode;
  empty?: ReactNode;
}

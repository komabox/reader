// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { CSSProperties, Ref } from "react";
import { useImperativeHandle, useRef } from "react";
import { readerCssVars } from "../layout/cssVars";
import type { PageSize } from "../layout/spreads";
import { usePointerTap } from "../navigation/usePointerTap";
import type { ReaderMessages, ReaderSettings } from "../settings/types";
import type { ReaderChapter, ReaderPage } from "../types";
import { LoadedPage } from "./LoadedPage";
import { scrollContainerTo } from "./stripDom";
import { scrollBehavior, stepSize } from "./stripScroll";
import type { PageAssetController } from "./usePageAssets";
import { useStripAutoScroll } from "./useStripAutoScroll";
import { useStripMountedPages } from "./useStripMountedPages";
import { useStripPositioning } from "./useStripPositioning";

/**
 * Imperative navigation commands exposed by {@link StripView} to the Reader
 * shell so keyboard scrolling and progress jumps never touch strip DOM nodes.
 */
export interface StripViewHandle {
  /** Scroll vertically by one configured step; held keys snap instead of smoothing. */
  scrollStep: (direction: "up" | "down", repeat: boolean) => void;
  /** Jump to the top or bottom of the strip. */
  jumpEdge: (to: "start" | "end") => void;
  /** Snap a 0-based page to the top of the viewport immediately. */
  scrollToPage: (pageIndex: number) => void;
}

/**
 * Props for {@link StripView}.
 *
 * @example
 * ```tsx
 * <StripView
 *   ref={stripRef}
 *   chapter={chapter}
 *   page={page}
 *   settings={settings}
 *   messages={DEFAULT_MESSAGES}
 *   assets={assets}
 *   onVisiblePage={reportVisiblePage}
 * />
 * ```
 */
export interface StripViewProps {
  /** Imperative scroll/jump handle for Reader keyboard and progress controls. */
  ref?: Ref<StripViewHandle> | undefined;
  chapter: ReaderChapter;
  /** Current 0-based reading page; used for initial positioning and external jumps. */
  page: number;
  settings: ReaderSettings;
  messages: ReaderMessages;
  /** Shared page-asset pipeline (cache, load states, retries, decoded sizes). */
  assets: PageAssetController;
  /** Honors reduced-motion preference by disabling smooth programmatic scrolls. */
  prefersReducedMotion?: boolean | undefined;
  /** Whether strip auto-scroll is currently active. */
  autoPlaying?: boolean | undefined;
  /** Called when strip auto-scroll finishes at the bottom or cannot scroll. */
  onAutoStop?: (() => void) | undefined;
  /** Called when the user double-taps the middle third of the strip. */
  onToggleChrome?: (() => void) | undefined;
  /** Called with the lowest reading-order page currently near the viewport. */
  onVisiblePage: (page: number) => void;
}

/** Reserve the page box before its bytes arrive so scrolling never jumps. */
function reservedAspect(page: ReaderPage): string {
  if (page.width !== undefined && page.height !== undefined && page.width > 0 && page.height > 0) {
    return `${page.width} / ${page.height}`;
  }
  return "2 / 3";
}

/**
 * Reserve layout without forcing full-strip whitespace. Original-fit pages use
 * their known intrinsic width so a small image does not sit in a wide blank box;
 * fit-width/fit-height let CSS derive the box from the strip width or viewport.
 */
function pageStyle(
  page: ReaderPage,
  fit: ReaderSettings["stripImageSize"],
  measured: PageSize | undefined,
): CSSProperties {
  const aspect =
    measured !== undefined && measured.width > 0 && measured.height > 0
      ? `${measured.width} / ${measured.height}`
      : reservedAspect(page);
  const style: CSSProperties = { aspectRatio: aspect };
  if (fit === "original") {
    // Known intrinsic width caps the reserved box; dimension-less pages keep the
    // strip-width fallback so they still reserve space inside the strip.
    style.width =
      page.width !== undefined && page.width > 0 ? `${page.width}px` : "var(--kx-strip-width)";
  }
  return style;
}

/**
 * Long-strip layout: one vertically scrolling column with a reserved box for
 * every page. Composes positioning, mounted-page observation, auto-scroll,
 * imperative commands, and middle-tap chrome toggling.
 */
export function StripView({
  ref,
  chapter,
  page,
  settings,
  messages,
  assets,
  prefersReducedMotion = false,
  autoPlaying = false,
  onAutoStop,
  onToggleChrome,
  onVisiblePage,
}: StripViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const { scrollToPage, reportVisiblePage } = useStripPositioning({
    scrollRef,
    chapterId: chapter.id,
    page,
    stripWidth: settings.stripWidth,
    onVisiblePage,
  });
  const { mounted } = useStripMountedPages({
    scrollRef,
    chapterId: chapter.id,
    pageCount: chapter.pages.length,
    reportVisiblePage,
  });

  useStripAutoScroll({
    scrollRef,
    settings,
    playing: autoPlaying,
    onStop: onAutoStop,
  });

  useImperativeHandle(
    ref,
    () => ({
      scrollStep(direction, repeat) {
        const container = scrollRef.current;
        if (container === null) return;
        const amount = stepSize(settings, { height: container.clientHeight });
        const behavior = scrollBehavior(settings.scrollStyle, {
          reducedMotion: prefersReducedMotion,
          repeat,
        });
        const top = container.scrollTop + (direction === "down" ? amount : -amount);
        scrollContainerTo(container, top, behavior);
      },
      jumpEdge(to) {
        const container = scrollRef.current;
        if (container === null) return;
        const behavior = scrollBehavior(settings.scrollStyle, {
          reducedMotion: prefersReducedMotion,
        });
        const top = to === "start" ? 0 : container.scrollHeight;
        scrollContainerTo(container, top, behavior);
      },
      scrollToPage,
    }),
    [prefersReducedMotion, scrollToPage, settings],
  );

  const { pointerHandlers } = usePointerTap({
    onTapZone: (zone, detail) => {
      if (zone === "middle" && detail >= 2) onToggleChrome?.();
    },
  });

  return (
    <div
      ref={scrollRef}
      className="kx-strip"
      data-scroll-style={settings.scrollStyle}
      style={readerCssVars(settings, {})}
      {...pointerHandlers}
    >
      {chapter.pages.map((item) => (
        <div
          key={`${chapter.id}:${item.index}`}
          className="kx-strip-page"
          data-page={item.index + 1}
          data-fit={settings.stripImageSize}
          data-stretch={settings.stretchSmallImages}
          style={pageStyle(item, settings.stripImageSize, assets.sizes.get(item.index))}
        >
          {mounted.has(item.index) ? (
            <LoadedPage
              chapterId={chapter.id}
              page={item}
              assets={assets}
              fit={settings.stripImageSize}
              stretch={settings.stretchSmallImages}
              messages={messages}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default StripView;

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { useEffect } from "react";
import { readerCssVars } from "../layout/cssVars";
import { pageAspectRatio } from "../layout/spreads";
import type { Spread } from "../layout/spreads";
import type { ReaderMessages, ReaderSettings } from "../settings/types";
import type { ReaderChapter, ReaderPage } from "../types";
import { LoadedPage } from "./LoadedPage";
import type { PageAssetController } from "./usePageAssets";
import { usePagedGestures } from "./usePagedGestures";

/**
 * Props for {@link PagedView}.
 *
 * @example
 * ```tsx
 * <PagedView
 *   chapter={chapter}
 *   spreads={spreads}
 *   spreadIndex={spreadIndex}
 *   settings={settings}
 *   messages={DEFAULT_MESSAGES}
 *   mountWindow={2}
 *   animateTurns
 *   assets={assets}
 *   onSwipe={turn}
 *   onTapZone={tap}
 * />
 * ```
 */
export interface PagedViewProps {
  chapter: ReaderChapter;
  spreads: Spread[];
  spreadIndex: number;
  settings: ReaderSettings;
  messages: ReaderMessages;
  mountWindow: number;
  /** Whether adjacent spread changes animate with a horizontal slide. */
  animateTurns: boolean;
  /** Shared page-asset pipeline (cache, load states, retries, decoded sizes). */
  assets: PageAssetController;
  onSwipe: (dir: "prev" | "next") => void;
  onTapZone: (zone: "left" | "middle" | "right", detail: number) => void;
}

/**
 * Paged layout: renders the current spread plus a window of neighbours so page
 * turns stay instant, preloads the adjacent spread, and delegates drag/slide
 * transitions and tap handling to {@link usePagedGestures}.
 *
 * Spreads arrive in visual order (RTL pages already reversed), so this
 * component never reorders pages itself.
 */
export function PagedView({
  chapter,
  spreads,
  spreadIndex,
  settings,
  messages,
  mountWindow,
  animateTurns,
  assets,
  onSwipe,
  onTapZone,
}: PagedViewProps) {
  const { stageRef, slideFrom, dragging, pointerHandlers } = usePagedGestures({
    spreads,
    spreadIndex,
    direction: settings.direction,
    animateTurns,
    onSwipe,
    onTapZone,
  });

  const { prefetch } = assets;
  // Prefetch the adjacent spreads through the shared asset pipeline.
  useEffect(() => {
    const nearby: ReaderPage[] = [];
    for (const index of [spreadIndex - 1, spreadIndex + 1]) {
      const spread = spreads[index];
      if (spread === undefined) continue;
      for (const pageIndex of spread.pages) {
        const page = chapter.pages[pageIndex];
        if (page !== undefined) nearby.push(page);
      }
    }
    prefetch(chapter.id, nearby);
  }, [chapter, prefetch, spreads, spreadIndex]);

  const mountedSpreads: number[] = [];
  if (spreads.length > 0) {
    const first = Math.max(0, spreadIndex - mountWindow);
    const last = Math.min(spreads.length - 1, spreadIndex + mountWindow);
    for (let index = first; index <= last; index += 1) mountedSpreads.push(index);
  }
  // The outgoing spread may sit outside the mount window; keep it rendered for
  // the length of the slide so there is something to animate away.
  if (slideFrom !== null && !mountedSpreads.includes(slideFrom)) {
    mountedSpreads.push(slideFrom);
  }

  // Keep both neighbours mounted during a drag so the preview can follow the
  // finger even outside the normal mount window.
  if (dragging) {
    for (const index of [spreadIndex - 1, spreadIndex + 1]) {
      if (index >= 0 && index < spreads.length && !mountedSpreads.includes(index)) {
        mountedSpreads.push(index);
      }
    }
  }

  return (
    <div
      ref={stageRef}
      className="kx-paged"
      style={readerCssVars(settings, {})}
      {...pointerHandlers}
    >
      {mountedSpreads.map((index) => {
        const spread = spreads[index];
        if (spread === undefined) return null;
        const active = index === spreadIndex;
        return (
          <div
            key={`${chapter.id}:${spread.pages.join(",")}`}
            className="kx-spread"
            data-spread={index}
            data-active={active}
            data-neighbor={
              index === spreadIndex - 1 ? "prev" : index === spreadIndex + 1 ? "next" : undefined
            }
            data-transition={
              index === slideFrom ? (spreadIndex > slideFrom ? "out-next" : "out-prev") : undefined
            }
            aria-hidden={!active}
          >
            {spread.pages.map((pageIndex) => {
              const page = chapter.pages[pageIndex];
              if (page === undefined) return null;
              const aspect = pageAspectRatio(page, assets.sizes.get(pageIndex));
              return (
                <LoadedPage
                  key={`${chapter.id}:${pageIndex}`}
                  chapterId={chapter.id}
                  page={page}
                  assets={assets}
                  fit={settings.pagedImageSize}
                  stretch={settings.stretchSmallImages}
                  aspect={aspect}
                  messages={messages}
                />
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

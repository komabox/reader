// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReactNode } from "react";
import type { ReaderMessages } from "../settings/types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ExpandIcon,
  GearIcon,
  ListIcon,
  MessageIcon,
  PauseIcon,
  PlayIcon,
  ShrinkIcon,
} from "./Icons";

/** Panels the rail can open. */
export type ToolbarPanel = "settings" | "chapters" | "comments";

/** Props for {@link ToolbarRail}. */
export interface ToolbarRailProps {
  /** Open a panel; later tasks attach the panel shell. */
  onOpen?: ((panel: ToolbarPanel) => void) | undefined;
  /** Request the previous chapter; omitted callbacks are inert. */
  onPrevChapter?: (() => void) | undefined;
  /** Request the next chapter; omitted callbacks are inert. */
  onNextChapter?: (() => void) | undefined;
  /** Toggle fullscreen; omitted callbacks are inert. */
  onFullscreen?: (() => void) | undefined;
  /** Whether the reader is currently fullscreen; swaps the icon and label. */
  fullscreen?: boolean | undefined;
  /** Whether auto-advance is running; renders a play/pause button when paired with `onTogglePlay`. */
  playing?: boolean | undefined;
  /** Toggle auto-advance; the play/pause button only renders when supplied. */
  onTogglePlay?: (() => void) | undefined;
  /** Disable unavailable actions. */
  disabled?:
    | {
        prevChapter?: boolean | undefined;
        nextChapter?: boolean | undefined;
        fullscreen?: boolean | undefined;
      }
    | undefined;
  /** Host-rendered controls appended after the built-ins. */
  extra?: ReactNode;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?: ReaderMessages | undefined;
  /** Extra classes appended to the rail. */
  className?: string | undefined;
}

/**
 * Floating toolbar rail with settings, chapter, comments, fullscreen and
 * chapter-navigation controls.
 *
 * @example
 * ```tsx
 * <ToolbarRail
 *   onOpen={openPanel}
 *   onPrevChapter={prev}
 *   onNextChapter={next}
 *   disabled={{ prevChapter: prev === null, nextChapter: next === null }}
 * />
 * ```
 */
export function ToolbarRail({
  onOpen,
  onPrevChapter,
  onNextChapter,
  onFullscreen,
  fullscreen = false,
  playing = false,
  onTogglePlay,
  disabled,
  extra,
  messages = DEFAULT_MESSAGES,
  className,
}: ToolbarRailProps) {
  const prevDisabled = disabled?.prevChapter ?? false;
  const nextDisabled = disabled?.nextChapter ?? false;

  return (
    <div
      className={["kx-toolbar-rail", className].filter(Boolean).join(" ")}
      role="toolbar"
      aria-orientation="horizontal"
    >
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.settings}
        onClick={() => onOpen?.("settings")}
      >
        <GearIcon />
      </button>
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.chapters}
        onClick={() => onOpen?.("chapters")}
      >
        <ListIcon />
      </button>
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.prevChapter}
        disabled={prevDisabled}
        onClick={onPrevChapter}
      >
        <ChevronLeftIcon />
      </button>
      {onTogglePlay === undefined ? null : (
        <button
          type="button"
          className="kx-icon-button"
          aria-label={playing ? messages.pause : messages.play}
          aria-pressed={playing}
          onClick={onTogglePlay}
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      )}
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.nextChapter}
        disabled={nextDisabled}
        onClick={onNextChapter}
      >
        <ChevronRightIcon />
      </button>
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.comments}
        onClick={() => onOpen?.("comments")}
      >
        <MessageIcon />
      </button>
      <button
        type="button"
        className="kx-icon-button"
        aria-label={fullscreen ? messages.exitFullscreen : messages.fullscreen}
        disabled={disabled?.fullscreen ?? false}
        onClick={onFullscreen}
      >
        {fullscreen ? <ShrinkIcon /> : <ExpandIcon />}
      </button>
      {extra}
    </div>
  );
}

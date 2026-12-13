// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReactNode } from "react";
import type { ReaderMessages } from "../settings/types";
import { DEFAULT_MESSAGES } from "../util/i18n";
import {
  BookIcon,
  ExpandIcon,
  GearIcon,
  HelpIcon,
  HomeIcon,
  ListIcon,
  MessageIcon,
  PauseIcon,
  PlayIcon,
  ShrinkIcon,
} from "./Icons";

/** Panels the rail can open. */
export type ToolbarPanel = "settings" | "chapters" | "comments" | "shortcuts";

/** Props for {@link ToolbarRail}. */
export interface ToolbarRailProps {
  /** Open the host's home surface; omitted hides the button. */
  onHome?: (() => void) | undefined;
  /** Open the host's book details; omitted hides the button. */
  onBook?: (() => void) | undefined;
  /** Open a panel in the reader's shared panel layer. */
  onOpen?: ((panel: ToolbarPanel) => void) | undefined;
  /** Whether to render the comments button; defaults to `true`. */
  showComments?: boolean | undefined;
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
 * Docked toolbar rail, top to bottom: host home and book actions, chapter list,
 * comments, fullscreen, auto-advance, settings, and the keyboard shortcut sheet.
 *
 * @example
 * ```tsx
 * <ToolbarRail
 *   onOpen={openPanel}
 *   onFullscreen={toggleFullscreen}
 *   disabled={{ fullscreen: false }}
 * />
 * ```
 */
export function ToolbarRail({
  onHome,
  onBook,
  onOpen,
  showComments = true,
  onFullscreen,
  fullscreen = false,
  playing = false,
  onTogglePlay,
  disabled,
  extra,
  messages = DEFAULT_MESSAGES,
  className,
}: ToolbarRailProps) {
  return (
    <div
      className={["kx-toolbar-rail", className].filter(Boolean).join(" ")}
      role="toolbar"
      aria-orientation="vertical"
    >
      {onHome === undefined ? null : (
        <button
          type="button"
          className="kx-icon-button"
          aria-label={messages.home}
          onClick={onHome}
        >
          <HomeIcon />
        </button>
      )}
      {onBook === undefined ? null : (
        <button
          type="button"
          className="kx-icon-button"
          aria-label={messages.book}
          onClick={onBook}
        >
          <BookIcon />
        </button>
      )}
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.chapters}
        onClick={() => onOpen?.("chapters")}
      >
        <ListIcon />
      </button>
      {showComments ? (
        <button
          type="button"
          className="kx-icon-button"
          aria-label={messages.comments}
          onClick={() => onOpen?.("comments")}
        >
          <MessageIcon />
        </button>
      ) : null}
      <button
        type="button"
        className="kx-icon-button"
        aria-label={fullscreen ? messages.exitFullscreen : messages.fullscreen}
        disabled={disabled?.fullscreen ?? false}
        onClick={onFullscreen}
      >
        {fullscreen ? <ShrinkIcon /> : <ExpandIcon />}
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
        aria-label={messages.settings}
        onClick={() => onOpen?.("settings")}
      >
        <GearIcon />
      </button>
      <button
        type="button"
        className="kx-icon-button"
        aria-label={messages.shortcuts}
        onClick={() => onOpen?.("shortcuts")}
      >
        <HelpIcon />
      </button>
      {extra}
    </div>
  );
}

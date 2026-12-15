// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReactNode } from "react";
import type { ReaderMessages } from "../settings/types";
import type { ReaderHostActionEvent } from "../types";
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
  /** Open the host's home surface; omitted with `homeHref` hides the action. */
  onHome?: ((event: ReaderHostActionEvent) => void) | undefined;
  /** Link to the host's home surface; renders a link instead of a button. */
  homeHref?: string | undefined;
  /** Open the host's book details; omitted with `bookHref` hides the action. */
  onBook?: ((event: ReaderHostActionEvent) => void) | undefined;
  /** Link to the host's book details; renders a link instead of a button. */
  bookHref?: string | undefined;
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

function HostAction({
  href,
  onAction,
  label,
  children,
}: {
  href: string | undefined;
  onAction: ((event: ReaderHostActionEvent) => void) | undefined;
  label: string;
  children: ReactNode;
}) {
  if (href !== undefined) {
    return (
      <a className="kx-icon-button" href={href} aria-label={label} onClick={onAction}>
        {children}
      </a>
    );
  }
  if (onAction === undefined) return null;
  return (
    <button type="button" className="kx-icon-button" aria-label={label} onClick={onAction}>
      {children}
    </button>
  );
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
  homeHref,
  onBook,
  bookHref,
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
      <HostAction href={homeHref} onAction={onHome} label={messages.home}>
        <HomeIcon />
      </HostAction>
      <HostAction href={bookHref} onAction={onBook} label={messages.book}>
        <BookIcon />
      </HostAction>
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

export default ToolbarRail;

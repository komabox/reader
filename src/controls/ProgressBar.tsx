// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

// Progress segments are fixed by spread position and never reordered.

import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { segmentAtPoint } from "../layout/progress";
import type { PageDirection, ProgressBarPosition, ReaderMessages } from "../settings/types";
import { DEFAULT_MESSAGES, formatMessage } from "../util/i18n";

/** Props for {@link ProgressBar}. */
export interface ProgressBarProps {
  /** Edge that hosts the track, or `"off"` to render nothing. */
  position: ProgressBarPosition;
  /** Number of spreads (or pages in strip mode). */
  spreadCount: number;
  /** First reading-order page index per spread; defaults to the spread index. */
  pageStarts?: readonly number[] | undefined;
  /** Index of the active spread. */
  currentSpread: number;
  /** Reading direction; RTL mirrors horizontal tracks. */
  direction: PageDirection;
  /** Jump to a spread, called on click and at the end of a drag. */
  onJump: (spreadIndex: number) => void;
  /** Called when a pointer drag starts. */
  onScrubStart?: (() => void) | undefined;
  /** Called when a pointer drag ends or is cancelled. */
  onScrubEnd?: (() => void) | undefined;
  /** User-visible copy; defaults to {@link DEFAULT_MESSAGES}. */
  messages?: ReaderMessages | undefined;
  /** Extra classes appended to the track wrapper. */
  className?: string | undefined;
}

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.max(0, Math.min(count - 1, index));
}

/**
 * Edge-mounted progress track with one segment per spread.
 *
 * Click a segment to jump, Tab to the track and use the arrow keys to move
 * focus between segments, or drag along the track to scrub (D13). The track
 * lives outside the auto-hiding chrome, so it stays visible while the reader
 * is idle.
 *
 * @example
 * ```tsx
 * <ProgressBar
 *   position="left"
 *   spreadCount={spreads.length}
 *   currentSpread={spreadIndex}
 *   direction="rtl"
 *   onJump={jumpToSpread}
 * />
 * ```
 */
export function ProgressBar({
  position,
  spreadCount,
  pageStarts,
  currentSpread,
  direction,
  onJump,
  onScrubStart,
  onScrubEnd,
  messages = DEFAULT_MESSAGES,
  className,
}: ProgressBarProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const scrubbingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const [preview, setPreview] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [roving, setRoving] = useState<number | null>(null);

  const vertical = position === "left" || position === "right";
  const mirrored = direction === "rtl" && (position === "top" || position === "bottom");
  const active = clampIndex(preview ?? currentSpread, spreadCount);
  const tabStop = clampIndex(roving ?? active, spreadCount);
  const readThrough = clampIndex(currentSpread, spreadCount);
  const labelIndex = preview ?? hovered;

  // A page turn moves the roving tab stop to the new active segment unless the
  // user is currently moving focus with the arrow keys.
  // currentSpread intentionally resets the roving tab stop.
  useEffect(() => {
    setRoving(null);
  }, [currentSpread]);

  const segmentFromPointer = (event: PointerEvent<HTMLElement>): number => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (rect === undefined || rect === null) return active;
    const fraction = vertical
      ? rect.height === 0
        ? 0
        : (event.clientY - rect.top) / rect.height
      : rect.width === 0
        ? 0
        : (event.clientX - rect.left) / rect.width;
    return segmentAtPoint(fraction, spreadCount, direction, mirrored);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (spreadCount <= 0) return;
    suppressClickRef.current = false;
    scrubbingRef.current = true;
    setHovered(null);
    setPreview(segmentFromPointer(event));
    onScrubStart?.();
    const target = event.currentTarget;
    if (typeof target.setPointerCapture === "function") {
      target.setPointerCapture(event.pointerId);
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (scrubbingRef.current) {
      setPreview(segmentFromPointer(event));
      return;
    }
    setHovered(segmentFromPointer(event));
  };

  const handlePointerLeave = () => {
    if (scrubbingRef.current) return;
    setHovered(null);
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setHovered(null);
  };

  const endScrub = (event: PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    const target = segmentFromPointer(event);
    scrubbingRef.current = false;
    suppressClickRef.current = true;
    setPreview(null);
    setHovered(target);
    onJump(target);
    onScrubEnd?.();
    const element = event.currentTarget;
    // Return focus to the reader so arrows keep paging instead of moving the cursor.
    element.closest<HTMLElement>(".kx-reader")?.focus({ preventScroll: true });
    if (typeof element.releasePointerCapture === "function") {
      element.releasePointerCapture(event.pointerId);
    }
  };

  const handlePointerCancel = () => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    setPreview(null);
    setHovered(null);
    onScrubEnd?.();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    const focusedIndex =
      target instanceof HTMLButtonElement ? buttonRefs.current.indexOf(target) : -1;
    const base = focusedIndex >= 0 ? focusedIndex : active;
    let delta: number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        // On mirrored RTL tracks the right edge is the first spread.
        delta = mirrored ? -1 : 1;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        delta = mirrored ? 1 : -1;
        break;
      default:
        return;
    }
    event.preventDefault();
    const focusIndex = Math.max(0, Math.min(spreadCount - 1, base + delta));
    setRoving(focusIndex);
    buttonRefs.current[focusIndex]?.focus();
  };

  const handleClick = (index: number, event: MouseEvent<HTMLButtonElement>) => {
    // A pointer drag already jumped on pointerup; do not jump twice for the
    // synthesized click. Keyboard activation (detail 0) is never suppressed.
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      if (event.detail > 0) return;
    }
    onJump(index);
  };

  if (position === "off" || spreadCount <= 0) return null;

  const segmentStarts = Array.from(
    { length: spreadCount },
    (_, index) => pageStarts?.[index] ?? index,
  );
  const labelPage = labelIndex === null ? null : (segmentStarts[labelIndex] ?? labelIndex) + 1;
  const renderedLabelIndex =
    labelIndex === null ? 0 : mirrored ? spreadCount - 1 - labelIndex : labelIndex;
  const labelStyle = vertical
    ? { top: `${((renderedLabelIndex + 0.5) / spreadCount) * 100}%` }
    : { left: `${((renderedLabelIndex + 0.5) / spreadCount) * 100}%` };

  return (
    // The surface is a pointer scrub area; its segment buttons are the keyboard controls.
    <div
      className={["kx-progress", className].filter(Boolean).join(" ")}
      data-position={position}
      data-direction={direction}
      data-previewing={preview === null ? undefined : "true"}
      ref={surfaceRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endScrub}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    >
      <div className="kx-progress__track">
        {segmentStarts.map((pageStart, index) => (
          <button
            key={index}
            type="button"
            className="kx-progress__segment"
            data-read={index < readThrough ? "true" : undefined}
            data-hovered={index === hovered ? "true" : undefined}
            tabIndex={index === tabStop ? 0 : -1}
            aria-label={formatMessage(messages.jumpToPage, { page: pageStart + 1 })}
            aria-current={index === active ? "true" : undefined}
            ref={(element) => {
              buttonRefs.current[index] = element;
            }}
            onFocus={() => {
              setRoving(index);
              setHovered(index);
            }}
            onClick={(event) => handleClick(index, event)}
          />
        ))}
      </div>
      {labelIndex === null || labelPage === null ? null : (
        <span className="kx-progress__label" aria-hidden="true" style={labelStyle}>
          {labelPage}
        </span>
      )}
    </div>
  );
}

export default ProgressBar;

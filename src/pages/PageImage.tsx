// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { CSSProperties } from "react";
import type { ReaderMessages } from "../settings/types";
import { formatMessage } from "../util/i18n";
import type { PageLoadState } from "./pageState";

/**
 * Props for {@link PageImage}.
 *
 * @example
 * ```tsx
 * const props: PageImageProps = {
 *   src: "blob:page-1",
 *   state: "loaded",
 *   alt: "Page 1",
 *   pageNumber: 1,
 *   fit: "fit-screen",
 *   stretch: false,
 *   messages: DEFAULT_MESSAGES,
 *   onRetry: () => reload(0),
 *   onLoad: () => tracker.loaded(0, Date.now()),
 *   onError: () => tracker.failed(0, Date.now()),
 * };
 * ```
 */
export interface PageImageProps {
  /** Blob or object URL for the page; `null` until the host resolves one. */
  src: string | null;
  /** Current load lifecycle for this page. */
  state: PageLoadState;
  /** Accessible description of the page image. */
  alt: string;
  /** 1-based page number substituted into status messages. */
  pageNumber: number;
  /** How the page box sizes itself inside the spread. */
  fit: "fit-screen" | "fit-width" | "original" | "fit-height";
  /** Opt in to upscaling images smaller than the page box. */
  stretch: boolean;
  /** Intrinsic width / height ratio, applied to the page box when known. */
  aspect?: number | string | undefined;
  /** User-visible copy, normally {@link DEFAULT_MESSAGES} with host overrides. */
  messages: ReaderMessages;
  /** Request another load attempt for a failed page. */
  onRetry: () => void;
  /**
   * The browser finished decoding the page image, with its intrinsic size so
   * callers without metadata (Komabox) can correct a placeholder aspect box.
   */
  onLoad: (size: { width: number; height: number }) => void;
  /** The browser failed to fetch or decode the page image. */
  onError: () => void;
  /**
   * Whether this page owns its own polite status live region and error alert.
   * Defaults to `true` for standalone use; paged/strip views pass `false`
   * because the Reader announces loading and failures reader-wide.
   */
  announce?: boolean;
}

/**
 * One page image with explicit loading, loaded, error and stalled states.
 *
 * The `<img>` mounts as soon as a URL exists and the page has not failed, so a
 * blob that resolves after the watchdog can still fire `onLoad` and recover a
 * stalled page. Loading announces progress through a polite live region while
 * the host resolves the blob URL; failed and stalled pages show a retry button
 * (and an alert when `announce` is on); the root box is sized by `fit`,
 * `stretch` and the optional intrinsic `aspect`.
 *
 * @example
 * ```tsx
 * <PageImage
 *   src={src}
 *   state={state}
 *   alt={`Page ${pageNumber}`}
 *   pageNumber={pageNumber}
 *   fit="fit-screen"
 *   stretch={false}
 *   messages={DEFAULT_MESSAGES}
 *   onRetry={() => retryPage(pageNumber)}
 *   onLoad={() => markLoaded(pageNumber)}
 *   onError={() => markFailed(pageNumber)}
 * />
 * ```
 */
export function PageImage({
  src,
  state,
  alt,
  pageNumber,
  fit,
  stretch,
  aspect,
  messages,
  onRetry,
  onLoad,
  onError,
  announce = true,
}: PageImageProps) {
  const showImage = src !== null && state !== "error";
  const page = String(pageNumber);
  const style: CSSProperties | undefined =
    aspect === undefined ? undefined : { aspectRatio: aspect as CSSProperties["aspectRatio"] };

  return (
    <div
      className="kx-page"
      data-fit={fit}
      data-stretch={stretch}
      data-page={pageNumber}
      style={style}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            onLoad({ width: naturalWidth, height: naturalHeight });
          }}
          onError={onError}
        />
      ) : null}
      <p className="kx-page__status" aria-live={announce ? "polite" : undefined}>
        {state === "loading" ? (
          <>
            <span className="kx-page__spinner" aria-hidden="true" />
            <span className="kx-sr-only">{formatMessage(messages.loadingPage, { page })}</span>
          </>
        ) : null}
      </p>
      {state === "error" || state === "stalled" ? (
        <div className="kx-page__error" role={announce ? "alert" : undefined}>
          <p>
            {state === "error"
              ? formatMessage(messages.pageFailed, { page })
              : formatMessage(messages.pageStalled, { page })}
          </p>
          <button type="button" className="kx-button" onClick={onRetry}>
            {messages.retry}
          </button>
        </div>
      ) : null}
    </div>
  );
}

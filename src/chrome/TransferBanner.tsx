// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderMessages } from "../settings/types";
import type { TransferStatus } from "../types";

/** Props for {@link TransferBanner}. */
export interface TransferBannerProps {
  /** Progress reported by the host while a chapter is a placeholder. */
  transfer?: TransferStatus | undefined;
  /** User-visible copy, normally {@link DEFAULT_MESSAGES} with host overrides. */
  messages: ReaderMessages;
  /** Extra classes appended to the banner. */
  className?: string | undefined;
}

/**
 * Status banner shown while a chapter is still transferring.
 *
 * Renders the localized transfer message, an optional source message and a
 * percentage, plus a native `<progress>` element when progress is known.
 *
 * @example
 * ```tsx
 * <TransferBanner
 *   transfer={{ state: "downloading", progress: 0.42 }}
 *   messages={DEFAULT_MESSAGES}
 * />
 * ```
 */
export function TransferBanner({ transfer, messages, className }: TransferBannerProps) {
  const percent =
    transfer === undefined
      ? undefined
      : Math.round(
          Math.min(1, Math.max(0, Number.isFinite(transfer.progress) ? transfer.progress : 0)) *
            100,
        );

  return (
    <div
      className={["kx-banner", "kx-banner--transfer", className].filter(Boolean).join(" ")}
      role="status"
      aria-live="polite"
    >
      <span>{messages.transferInProgress}</span>
      {transfer?.message !== undefined ? <span>{transfer.message}</span> : null}
      {percent !== undefined ? <span className="kx-banner__progress-text">{percent}%</span> : null}
      {percent !== undefined ? (
        <progress
          className="kx-banner__progress"
          max={100}
          value={percent}
          aria-label={messages.transferInProgress}
        />
      ) : null}
    </div>
  );
}

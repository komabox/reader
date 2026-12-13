// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { createElement, useCallback, useState } from "react";
import type { ReactNode } from "react";

/**
 * Replace the text currently held by an announcer's live region.
 *
 * @example
 * ```ts
 * const [announce, region] = useAnnouncer();
 * announce("Page 3 of 12");
 * ```
 */
export type Announce = (text: string) => void;

/**
 * A single polite live region for reader-wide status announcements.
 *
 * The region stays mounted so screen readers keep observing it; only its text
 * changes. The returned node is visually hidden but still exposed to assistive
 * technology. Repeated identical messages receive an invisible nonce so the
 * update still reaches the live region.
 *
 * @example
 * ```tsx
 * const [announce, announcer] = useAnnouncer();
 * return <div>{announcer}<Stage /></div>;
 * ```
 */
export function useAnnouncer(): [announce: Announce, node: ReactNode] {
  const [message, setMessage] = useState("");
  const announce = useCallback<Announce>((text) => {
    setMessage((previous) => (previous === text ? `${text}\u200b` : text));
  }, []);

  const node = createElement(
    "div",
    {
      className: "kx-sr-only",
      "data-kx-announcer": "true",
      "aria-live": "polite",
      "aria-atomic": "true",
    },
    message,
  );

  return [announce, node];
}

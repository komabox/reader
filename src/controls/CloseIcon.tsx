// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { SVGProps } from "react";

/**
 * Close a panel. Kept in its own module so the entry bundle does not pull in
 * the rest of the toolbar icon set.
 */
export function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      aria-hidden="true"
      {...props}
    >
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

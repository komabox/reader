// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReactNode } from "react";

/** Props for {@link Chrome}. */
export interface ChromeProps {
  /** Whether the overlay is interactive; hidden chrome must stay non-focusable. */
  visible: boolean;
  /** Optional host header content. */
  header?: ReactNode;
  /** Progress track slot, usually a {@link ProgressBar}. */
  progress?: ReactNode;
  /** Toolbar slot, usually a {@link ToolbarRail}. */
  toolbar?: ReactNode;
  /** Additional overlays (panels, banners, end cards). */
  children?: ReactNode;
  /** Extra classes appended to the chrome wrapper. */
  className?: string | undefined;
}

/**
 * Overlay container for the reader chrome: header, progress track, toolbar rail
 * and any host-rendered children.
 *
 * @example
 * ```tsx
 * <Chrome visible={chromeVisible} header={<h1>Chapter 1</h1>} progress={<ProgressBar />}>
 *   <TransferBanner />
 * </Chrome>
 * ```
 */
export function Chrome({ visible, header, progress, toolbar, children, className }: ChromeProps) {
  return (
    <div
      className={["kx-chrome", className].filter(Boolean).join(" ")}
      data-visible={visible ? "true" : "false"}
    >
      {header === undefined || header === null ? null : (
        <header className="kx-chrome__header">{header}</header>
      )}
      {progress}
      {toolbar}
      {children}
    </div>
  );
}

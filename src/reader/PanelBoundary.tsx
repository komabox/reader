// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { Component, Suspense, useEffect } from "react";
import type { ReactNode, RefObject } from "react";
import { CloseIcon } from "../controls/CloseIcon";
import { focusFirstWithin } from "../util/focusTrap";

interface PanelFallbackProps {
  label: string;
  closeLabel: string;
  onClose: () => void;
}

/** Stable dialog shell shown while a panel chunk loads or after it fails. */
export function PanelFallback({ label, closeLabel, onClose }: PanelFallbackProps) {
  return (
    <div className="kx-panel" role="dialog" aria-modal="true" aria-label={label}>
      <div className="kx-panel__header">
        <h2 className="kx-panel__title">{label}</h2>
        <button type="button" className="kx-icon-button" aria-label={closeLabel} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
    </div>
  );
}

interface ChunkErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface ChunkErrorBoundaryState {
  failed: boolean;
}

/**
 * Internal error boundary for lazy chunks. A failed chunk renders the supplied
 * fallback instead of tearing down the whole reader.
 */
export class ChunkErrorBoundary extends Component<
  ChunkErrorBoundaryProps,
  ChunkErrorBoundaryState
> {
  override state: ChunkErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ChunkErrorBoundaryState {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Suspense + error boundary for optional lazy chunks that render nothing while loading or failed. */
export function LazySlot({ children }: { children: ReactNode }) {
  return (
    <ChunkErrorBoundary fallback={null}>
      <Suspense fallback={null}>{children}</Suspense>
    </ChunkErrorBoundary>
  );
}

/**
 * Focuses the panel layer after mounting. A resolved panel and an error
 * fallback each mount one, so focus moves back into the dialog when the lazy
 * body replaces the shell instead of dropping to `document.body`.
 */
function PanelFocusAnchor({ layerRef }: { layerRef: RefObject<HTMLElement | null> }) {
  useEffect(() => {
    const layer = layerRef.current;
    if (layer !== null) focusFirstWithin(layer);
  }, [layerRef]);

  return null;
}

interface LazyPanelProps extends PanelFallbackProps {
  layerRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/**
 * Suspense shell for code-split panels: a stable dialog fallback, an error
 * boundary for chunk failures, and focus restoration when the real body lands.
 */
export function LazyPanel({ layerRef, label, closeLabel, onClose, children }: LazyPanelProps) {
  const shell = <PanelFallback label={label} closeLabel={closeLabel} onClose={onClose} />;
  // Only focus after the lazy body resolves. The initial shell is focused by
  // the focus trap, which must capture the trigger that opened the panel.
  const errorFallback = (
    <>
      <PanelFocusAnchor layerRef={layerRef} />
      {shell}
    </>
  );

  return (
    <Suspense fallback={shell}>
      <ChunkErrorBoundary fallback={errorFallback}>
        <PanelFocusAnchor layerRef={layerRef} />
        {children}
      </ChunkErrorBoundary>
    </Suspense>
  );
}

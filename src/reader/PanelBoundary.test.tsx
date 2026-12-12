// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, within } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LazyPanel } from "./PanelBoundary";

function ThrowingPanel(): never {
  throw new Error("chunk failed to load");
}

function Harness() {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(true);

  return (
    <div className="kx-panel-layer" ref={layerRef} tabIndex={-1}>
      {open ? (
        <LazyPanel
          layerRef={layerRef}
          label="Settings"
          closeLabel="Close"
          onClose={() => setOpen(false)}
        >
          <ThrowingPanel />
        </LazyPanel>
      ) : null}
    </div>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("LazyPanel", () => {
  it("renders a closable dialog fallback when the panel chunk throws", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Harness />, { onCaughtError: () => {} });

    const dialog = screen.getByRole("dialog", { name: "Settings" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument();
    expect(consoleError).not.toHaveBeenCalled();
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { useFocusTrap } from "./focusTrap";

function TrapFixture({ focusable = true }: { focusable?: boolean }): ReactElement {
  const [open, setOpen] = useState(false);
  const layerRef = useRef<HTMLDivElement | null>(null);
  useFocusTrap(layerRef, open);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <button type="button">Outside</button>
      {open ? (
        <div ref={layerRef} tabIndex={-1} data-testid="layer">
          {focusable ? (
            <>
              <button type="button">First</button>
              <button type="button">Middle</button>
              <button type="button" onClick={() => setOpen(false)}>
                Last
              </button>
            </>
          ) : (
            <p>No controls here</p>
          )}
        </div>
      ) : null}
    </>
  );
}

describe("useFocusTrap", () => {
  it("moves focus to the first focusable element when activated", () => {
    render(<TrapFixture />);

    fireEvent.click(screen.getByRole("button", { name: "Open" }));

    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
  });

  it("wraps Tab from the last focusable element back to the first", () => {
    render(<TrapFixture />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));

    const last = screen.getByRole("button", { name: "Last" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });

    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();
  });

  it("wraps Shift+Tab from the first focusable element to the last", () => {
    render(<TrapFixture />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));

    const first = screen.getByRole("button", { name: "First" });
    first.focus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });

    expect(screen.getByRole("button", { name: "Last" })).toHaveFocus();
  });

  it("falls back to focusing the container when it has no focusable children", () => {
    render(<TrapFixture focusable={false} />);

    fireEvent.click(screen.getByRole("button", { name: "Open" }));

    expect(screen.getByTestId("layer")).toHaveFocus();
  });

  it("restores focus to the element that was focused before activation", () => {
    render(<TrapFixture />);
    const open = screen.getByRole("button", { name: "Open" });

    open.focus();
    fireEvent.click(open);
    expect(screen.getByRole("button", { name: "First" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Last" }));

    expect(open).toHaveFocus();
  });
});

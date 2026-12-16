// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { KeyContext, ReaderAction } from "./keys";
import { useKeyboard } from "./useKeyboard";

interface HarnessProps {
  context: KeyContext;
  onAction: (action: ReaderAction, meta: { repeat: boolean }) => void;
  enabled?: boolean;
  targetOwnsNavigation?: (target: Element) => boolean;
}

function Harness({ context, onAction, enabled, targetOwnsNavigation }: HarnessProps) {
  useKeyboard({ context, onAction, enabled, targetOwnsNavigation });
  return (
    <div>
      <button type="button">Toolbar</button>
      <div role="slider" tabIndex={0} aria-valuenow={1}>
        Slider
      </div>
      <div className="custom-track">
        <button type="button">Track segment</button>
      </div>
      <select aria-label="Mode">
        <option value="single">Single</option>
      </select>
    </div>
  );
}

const baseContext: KeyContext = { mode: "single", direction: "ltr", panel: null };

describe("useKeyboard", () => {
  it("dispatches resolved actions with repeat metadata and calls preventDefault", () => {
    const onAction = vi.fn();
    render(<Harness context={baseContext} onAction={onAction} />);

    const handled = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      repeat: true,
      cancelable: true,
    });
    window.dispatchEvent(handled);

    expect(handled.defaultPrevented).toBe(true);
    expect(onAction).toHaveBeenCalledWith({ type: "nextPage" }, { repeat: true });

    const unhandled = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    window.dispatchEvent(unhandled);

    expect(unhandled.defaultPrevented).toBe(false);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("classifies buttons, ARIA composite controls, and custom navigation owners", () => {
    const onAction = vi.fn();
    render(
      <Harness
        context={baseContext}
        onAction={onAction}
        targetOwnsNavigation={(el) => el.closest(".custom-track") !== null}
      />,
    );

    const toolbar = screen.getByRole("button", { name: "Toolbar" });
    fireEvent.keyDown(toolbar, { key: " " });
    expect(onAction).not.toHaveBeenCalled();

    fireEvent.keyDown(toolbar, { key: "ArrowRight" });
    expect(onAction).toHaveBeenLastCalledWith({ type: "nextPage" }, { repeat: false });

    const slider = screen.getByRole("slider");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(onAction).toHaveBeenCalledTimes(1);

    const segment = screen.getByRole("button", { name: "Track segment" });
    fireEvent.keyDown(segment, { key: "ArrowRight" });
    expect(onAction).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(segment, { key: "c" });
    expect(onAction).toHaveBeenLastCalledWith(
      { type: "openPanel", panel: "chapters" },
      { repeat: false },
    );
  });

  it("handles Escape inside a form control when a panel is open and stops when disabled", () => {
    const onAction = vi.fn();
    const { rerender } = render(
      <Harness context={{ ...baseContext, panel: "settings" }} onAction={onAction} />,
    );

    const select = screen.getByLabelText("Mode");
    fireEvent.keyDown(select, { key: "Escape" });
    expect(onAction).toHaveBeenCalledWith({ type: "escape" }, { repeat: false });

    rerender(<Harness context={baseContext} onAction={onAction} enabled={false} />);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

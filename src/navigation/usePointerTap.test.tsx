// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mockRect } from "../test/readerFixtures";
import { usePointerTap } from "./usePointerTap";
import type { PointerTapController } from "./usePointerTap";

function Harness({
  onTapZone,
  onReady,
}: {
  onTapZone: (zone: "left" | "middle" | "right", detail: number) => void;
  onReady?: (tap: PointerTapController) => void;
}) {
  const tap = usePointerTap({ onTapZone });
  onReady?.(tap);
  return (
    <div data-testid="stage" {...tap.pointerHandlers}>
      <button type="button">Inner action</button>
    </div>
  );
}

function tap(stage: HTMLElement, clientX: number, pointerId = 1, detail = 1): void {
  fireEvent.pointerDown(stage, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.pointerUp(stage, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.click(stage, { clientX, detail });
}

describe("usePointerTap", () => {
  it("reports edge taps with click detail and resolves middle double taps", () => {
    const onTapZone = vi.fn();
    render(<Harness onTapZone={onTapZone} />);
    const stage = screen.getByTestId("stage");
    mockRect(stage, 900, 600);

    tap(stage, 100, 1, 3);
    expect(onTapZone).toHaveBeenLastCalledWith("left", 3);

    // A single middle tap is only a candidate for the double tap window.
    tap(stage, 450, 2);
    expect(onTapZone).toHaveBeenCalledTimes(1);
    tap(stage, 450, 3);
    expect(onTapZone).toHaveBeenLastCalledWith("middle", 2);
  });

  it("ignores non-primary buttons and mismatched pointer ids", () => {
    let current: PointerTapController | null = null;
    const onTapZone = vi.fn();
    render(
      <Harness
        onTapZone={onTapZone}
        onReady={(tap) => {
          current = tap;
        }}
      />,
    );
    const stage = screen.getByTestId("stage");
    const getTap = () => {
      if (current === null) throw new Error("tap not mounted");
      return current;
    };

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 100, clientY: 100, button: 2 });
    expect(getTap().activePointer()).toBeNull();
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 100, clientY: 100, button: 2 });
    expect(getTap().activePointer()).toBeNull();

    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 100, clientY: 100, button: 0 });
    expect(getTap().activePointer()?.pointerId).toBe(2);
    // A secondary button or mismatched pointer release must not clobber the active pointer.
    fireEvent.pointerDown(stage, { pointerId: 9, clientX: 100, clientY: 100, button: 2 });
    fireEvent.pointerUp(stage, { pointerId: 3, clientX: 100, clientY: 100, button: 0 });
    expect(getTap().activePointer()?.pointerId).toBe(2);
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 100, clientY: 100, button: 0 });
    expect(getTap().activePointer()).toBeNull();
    expect(onTapZone).not.toHaveBeenCalled();

    mockRect(stage, 900, 600);
    tap(stage, 100, 4, 1);
    expect(onTapZone).toHaveBeenCalledWith("left", 1);
  });

  it("ignores button clicks, drags and cancelled taps", () => {
    const onTapZone = vi.fn();
    render(<Harness onTapZone={onTapZone} />);
    const stage = screen.getByTestId("stage");
    mockRect(stage, 900, 600);

    fireEvent.click(screen.getByRole("button", { name: "Inner action" }), {
      clientX: 100,
      detail: 1,
    });
    expect(onTapZone).not.toHaveBeenCalled();

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 450, clientY: 100, button: 0 });
    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 450, clientY: 160, button: 0 });
    fireEvent.click(stage, { clientX: 450, detail: 1 });
    expect(onTapZone).not.toHaveBeenCalled();

    tap(stage, 450, 2);
    fireEvent.pointerDown(stage, { pointerId: 3, clientX: 450, clientY: 100, button: 0 });
    fireEvent.pointerCancel(stage);
    fireEvent.click(stage, { clientX: 450, detail: 1 });
    expect(onTapZone).not.toHaveBeenCalled();
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mockRect, tap } from "../test/readerFixtures";
import { usePagedGestures } from "./usePagedGestures";
import type { UsePagedGesturesOptions } from "./usePagedGestures";

function StageHarness(options: UsePagedGesturesOptions) {
  const { stageRef, slideFrom, dragging, pointerHandlers } = usePagedGestures(options);
  return (
    <div
      ref={stageRef}
      data-testid="stage"
      data-slide-from={slideFrom ?? ""}
      data-dragging={dragging ? "true" : "false"}
      {...pointerHandlers}
    >
      <button type="button">Inner action</button>
    </div>
  );
}

const spreads = [{ pages: [0] }, { pages: [1] }, { pages: [2] }];

describe("usePagedGestures", () => {
  it("clears live drag styles on pointercancel or returning to zero offset", () => {
    const onSwipe = vi.fn();
    const onTapZone = vi.fn();
    render(
      <StageHarness
        spreads={spreads}
        spreadIndex={1}
        direction="ltr"
        animateTurns
        onSwipe={onSwipe}
        onTapZone={onTapZone}
      />,
    );
    const stage = screen.getByTestId("stage");
    mockRect(stage, 900, 600);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 280, clientY: 100 });
    expect(stage).toHaveAttribute("data-dragging", "true");
    expect(stage).toHaveAttribute("data-drag", "next");

    // Moving back to origin clears preview attributes cleanly.
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 400, clientY: 100 });
    expect(stage).toHaveAttribute("data-dragging", "false");
    expect(stage).not.toHaveAttribute("data-drag");

    // Pointer cancel finishes and clears any active drag without committing.
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 280, clientY: 100 });
    fireEvent.pointerCancel(stage, { pointerId: 1 });
    expect(stage).toHaveAttribute("data-dragging", "false");
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it("preserves an active drag across secondary pointers and cleans up before a new primary pointer", () => {
    const onSwipe = vi.fn();
    render(
      <StageHarness
        spreads={spreads}
        spreadIndex={1}
        direction="ltr"
        animateTurns
        onSwipe={onSwipe}
        onTapZone={vi.fn()}
      />,
    );
    const stage = screen.getByTestId("stage");
    mockRect(stage, 900, 600);

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 280, clientY: 100 });
    expect(stage).toHaveAttribute("data-dragging", "true");

    // Non-primary button or unrelated pointer release must not disrupt the live drag.
    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 300, clientY: 100, button: 2 });
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 300, clientY: 100, button: 0 });
    expect(stage).toHaveAttribute("data-dragging", "true");
    expect(stage).toHaveAttribute("data-drag", "next");

    // A new primary pointer cleans up any orphaned drag preview instead of stranding it.
    fireEvent.pointerDown(stage, { pointerId: 3, clientX: 400, clientY: 100, button: 0 });
    expect(stage).toHaveAttribute("data-dragging", "false");
    expect(stage).not.toHaveAttribute("data-drag");
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it("captures the primary pointer so releases outside the stage still finish the drag", () => {
    const onSwipe = vi.fn();
    render(
      <StageHarness
        spreads={spreads}
        spreadIndex={0}
        direction="ltr"
        animateTurns
        onSwipe={onSwipe}
        onTapZone={vi.fn()}
      />,
    );
    const stage = screen.getByTestId("stage");
    mockRect(stage, 900, 600);
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    Object.assign(stage, { setPointerCapture, releasePointerCapture });

    fireEvent.pointerDown(stage, { pointerId: 1, clientX: 400, clientY: 100, button: 0 });
    expect(setPointerCapture).not.toHaveBeenCalled();

    fireEvent.pointerMove(stage, { pointerId: 1, clientX: 220, clientY: 102 });
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(stage).toHaveAttribute("data-drag", "next");

    fireEvent.pointerUp(stage, { pointerId: 1, clientX: 220, clientY: 102, button: 0 });
    expect(onSwipe).toHaveBeenCalledWith("next");
    expect(releasePointerCapture).toHaveBeenCalledWith(1);
    expect(stage).not.toHaveAttribute("data-drag");

    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 400, clientY: 100, button: 0 });
    fireEvent.pointerMove(stage, { pointerId: 2, clientX: 220, clientY: 102 });
    expect(setPointerCapture).toHaveBeenLastCalledWith(2);
    fireEvent.pointerCancel(stage, { pointerId: 2 });
    expect(releasePointerCapture).toHaveBeenLastCalledWith(2);
  });

  it("captures the pointer only once a drag starts so inner buttons keep click targeting", () => {
    const onSwipe = vi.fn();
    const onTapZone = vi.fn();
    render(
      <StageHarness
        spreads={spreads}
        spreadIndex={0}
        direction="ltr"
        animateTurns
        onSwipe={onSwipe}
        onTapZone={onTapZone}
      />,
    );
    const stage = screen.getByTestId("stage");
    const button = screen.getByRole("button", { name: "Inner action" });
    mockRect(stage, 900, 600);
    const setPointerCapture = vi.fn();
    const releasePointerCapture = vi.fn();
    Object.assign(stage, { setPointerCapture, releasePointerCapture });

    fireEvent.pointerDown(button, { pointerId: 1, clientX: 850, clientY: 100, button: 0 });
    expect(setPointerCapture).not.toHaveBeenCalled();
    fireEvent.pointerUp(button, { pointerId: 1, clientX: 850, clientY: 100, button: 0 });
    expect(releasePointerCapture).not.toHaveBeenCalled();
    fireEvent.click(button, { clientX: 850, detail: 1 });
    expect(onTapZone).not.toHaveBeenCalled();

    fireEvent.pointerDown(stage, { pointerId: 2, clientX: 400, clientY: 100, button: 0 });
    expect(setPointerCapture).not.toHaveBeenCalled();
    fireEvent.pointerMove(stage, { pointerId: 2, clientX: 220, clientY: 102 });
    expect(setPointerCapture).toHaveBeenCalledWith(2);
    fireEvent.pointerUp(stage, { pointerId: 2, clientX: 220, clientY: 102, button: 0 });
    expect(onSwipe).toHaveBeenCalledWith("next");
    expect(releasePointerCapture).toHaveBeenCalledWith(2);
  });

  it("ignores clicks on buttons and requires two middle taps within the window", () => {
    const onSwipe = vi.fn();
    const onTapZone = vi.fn();
    render(
      <StageHarness
        spreads={spreads}
        spreadIndex={0}
        direction="ltr"
        animateTurns
        onSwipe={onSwipe}
        onTapZone={onTapZone}
      />,
    );
    const stage = screen.getByTestId("stage");
    mockRect(stage, 900, 600);

    // Clicking an inner button never fires tap zones.
    fireEvent.click(screen.getByRole("button", { name: "Inner action" }), {
      clientX: 850,
      detail: 1,
    });
    expect(onTapZone).not.toHaveBeenCalled();

    // Single middle tap does not emit; second middle tap emits detail 2.
    tap(stage, 450, 1);
    expect(onTapZone).not.toHaveBeenCalled();
    tap(stage, 450, 2);
    expect(onTapZone).toHaveBeenCalledWith("middle", 2);
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { ProgressBar } from "./ProgressBar";

function mockRect(element: Element, width: number, height: number): void {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  });
}

function renderBar(overrides: Partial<Parameters<typeof ProgressBar>[0]> = {}) {
  const onJump = vi.fn();
  const onScrubStart = vi.fn();
  const onScrubEnd = vi.fn();
  const result = render(
    <ProgressBar
      position="left"
      spreadCount={5}
      currentSpread={2}
      direction="ltr"
      onJump={onJump}
      onScrubStart={onScrubStart}
      onScrubEnd={onScrubEnd}
      {...overrides}
    />,
  );
  return { onJump, onScrubStart, onScrubEnd, ...result };
}

describe("ProgressBar", () => {
  it("renders one labelled button per spread and marks the active one", () => {
    const { container } = renderBar();

    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(5);
    expect(buttons[0]).toHaveAccessibleName("Jump to page 1");
    expect(buttons[4]).toHaveAccessibleName("Jump to page 5");
    expect(container.querySelector(".kx-progress")).toHaveAttribute("data-position", "left");

    const active = container.querySelectorAll('[aria-current="true"]');
    expect(active).toHaveLength(1);
    expect(buttons[2]).toHaveAttribute("aria-current", "true");
  });

  it("marks spreads before the current one as read", () => {
    const { container } = renderBar();
    const segments = container.querySelectorAll(".kx-progress__segment");

    expect(segments[0]).toHaveAttribute("data-read", "true");
    expect(segments[1]).toHaveAttribute("data-read", "true");
    expect(segments[2]).not.toHaveAttribute("data-read");
    expect(segments[3]).not.toHaveAttribute("data-read");
    expect(segments[4]).not.toHaveAttribute("data-read");
  });

  it("previews the hovered segment and clears it when the pointer leaves", () => {
    const { container, onJump } = renderBar();
    const surface = container.querySelector<HTMLElement>(".kx-progress");
    if (surface === null) throw new Error("progress surface not rendered");
    mockRect(surface, 20, 500);

    fireEvent.pointerMove(surface, { clientX: 10, clientY: 450, pointerId: 1 });

    const segments = container.querySelectorAll(".kx-progress__segment");
    expect(segments[4]).toHaveAttribute("data-hovered", "true");
    expect(container.querySelector(".kx-progress__label")).toHaveTextContent("5");
    expect(segments[2]).toHaveAttribute("aria-current", "true");
    expect(onJump).not.toHaveBeenCalled();

    fireEvent.pointerOut(surface, { relatedTarget: document.body });

    expect(container.querySelector(".kx-progress__label")).toBeNull();
    expect(container.querySelector('[data-hovered="true"]')).toBeNull();
  });

  it("shows keyboard focus previews and mirrors the label on RTL tracks", () => {
    const { container, unmount } = renderBar();
    const buttons = container.querySelectorAll<HTMLButtonElement>(".kx-progress__segment");

    act(() => {
      buttons[1]?.focus();
    });

    expect(container.querySelector(".kx-progress__label")).toHaveTextContent("2");
    expect(buttons[1]).toHaveAttribute("data-hovered", "true");
    unmount();

    const rtl = renderBar({ position: "bottom", direction: "rtl" });
    const rtlSurface = rtl.container.querySelector<HTMLElement>(".kx-progress");
    if (rtlSurface === null) throw new Error("progress surface not rendered");
    mockRect(rtlSurface, 500, 20);

    fireEvent.pointerMove(rtlSurface, { clientX: 450, clientY: 10, pointerId: 1 });

    expect(rtlSurface).toHaveAttribute("data-direction", "rtl");
    expect(rtl.container.querySelector(".kx-progress__label")).toHaveStyle({ left: "90%" });
  });

  it("jumps to the clicked segment", () => {
    const { onJump } = renderBar();

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 5" }));

    expect(onJump).toHaveBeenCalledWith(4);
    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it("moves focus with arrow keys and keeps a single roving tab stop", () => {
    const { container } = renderBar();
    const buttons = container.querySelectorAll<HTMLButtonElement>(".kx-progress__segment");
    expect(buttons).toHaveLength(5);

    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    expect(buttons[2]).toHaveAttribute("tabindex", "0");
    expect(buttons[0]).toHaveAttribute("tabindex", "-1");

    act(() => {
      buttons[0]?.focus();
    });
    expect(buttons[0]).toHaveFocus();

    fireEvent.keyDown(buttons[0] as HTMLButtonElement, { key: "ArrowRight" });
    expect(buttons[1]).toHaveFocus();

    fireEvent.keyDown(buttons[1] as HTMLButtonElement, { key: "ArrowDown" });
    expect(buttons[2]).toHaveFocus();

    fireEvent.keyDown(buttons[2] as HTMLButtonElement, { key: "ArrowLeft" });
    expect(buttons[1]).toHaveFocus();

    fireEvent.keyDown(buttons[1] as HTMLButtonElement, { key: "ArrowUp" });
    expect(buttons[0]).toHaveFocus();

    act(() => {
      buttons[2]?.focus();
    });
    fireEvent.keyDown(buttons[2] as HTMLButtonElement, { key: "ArrowRight" });

    expect(buttons[3]).toHaveFocus();
    expect(buttons[3]).toHaveAttribute("tabindex", "0");
    expect(container.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });

  it("reverses arrow direction on mirrored RTL tracks", () => {
    const { container } = renderBar({ position: "bottom", direction: "rtl" });
    const buttons = container.querySelectorAll<HTMLButtonElement>(".kx-progress__segment");

    act(() => {
      buttons[2]?.focus();
    });
    fireEvent.keyDown(buttons[2] as HTMLButtonElement, { key: "ArrowRight" });

    expect(buttons[1]).toHaveFocus();
  });

  it("renders nothing when the position is off", () => {
    const { container } = renderBar({ position: "off" });

    expect(container).toBeEmptyDOMElement();
  });

  it("labels segments from spread start pages", () => {
    renderBar({ spreadCount: 3, pageStarts: [0, 2, 4] });

    expect(screen.getByRole("button", { name: "Jump to page 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to page 3" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Jump to page 5" })).toBeInTheDocument();
  });

  it.each([
    {
      label: "the full horizontal surface",
      position: "bottom" as const,
      direction: "ltr" as const,
      width: 500,
      height: 20,
      point: { clientX: 450, clientY: 10 },
    },
    {
      label: "the vertical axis on a right-edge track",
      position: "right" as const,
      direction: "ltr" as const,
      width: 20,
      height: 500,
      point: { clientX: 10, clientY: 400 },
    },
    {
      label: "a mirrored RTL track",
      position: "bottom" as const,
      direction: "rtl" as const,
      width: 500,
      height: 20,
      point: { clientX: 50, clientY: 10 },
    },
  ])("maps $label to the last segment", ({ position, direction, width, height, point }) => {
    const { container, onJump } = renderBar({ position, direction });
    const surface = container.querySelector<HTMLElement>(".kx-progress");
    if (surface === null) throw new Error("progress surface not rendered");
    mockRect(surface, width, height);

    fireEvent.pointerDown(surface, { ...point, pointerId: 1 });
    fireEvent.pointerUp(surface, { ...point, pointerId: 1 });

    expect(onJump).toHaveBeenCalledWith(4);
  });

  it("scrubs a preview on drag and jumps on pointer up", () => {
    const { container, onJump, onScrubStart, onScrubEnd } = renderBar({ position: "bottom" });
    const surface = container.querySelector<HTMLElement>(".kx-progress");
    const track = container.querySelector<HTMLElement>(".kx-progress__track");
    if (surface === null || track === null) throw new Error("progress track not rendered");
    mockRect(surface, 500, 20);

    fireEvent.pointerDown(track, { clientX: 250, clientY: 20, pointerId: 1 });
    expect(onScrubStart).toHaveBeenCalledTimes(1);

    const segments = container.querySelectorAll(".kx-progress__segment");
    expect(segments[2]).toHaveAttribute("aria-current", "true");
    expect(container.querySelector(".kx-progress__label")).toHaveTextContent("3");
    expect(onJump).not.toHaveBeenCalled();

    fireEvent.pointerMove(track, { clientX: 450, clientY: 20, pointerId: 1 });
    expect(segments[4]).toHaveAttribute("aria-current", "true");
    expect(container.querySelector(".kx-progress__label")).toHaveTextContent("5");

    fireEvent.pointerUp(track, { clientX: 450, clientY: 20, pointerId: 1 });
    expect(onJump).toHaveBeenCalledWith(4);
    expect(onJump).toHaveBeenCalledTimes(1);
    expect(onScrubEnd).toHaveBeenCalledTimes(1);
  });

  it("does not double-jump for the click synthesized after pointerup", () => {
    const { container, onJump } = renderBar({ position: "bottom" });
    const surface = container.querySelector<HTMLElement>(".kx-progress");
    if (surface === null) throw new Error("progress surface not rendered");
    mockRect(surface, 500, 20);

    fireEvent.pointerDown(surface, { clientX: 250, clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(surface, { clientX: 250, clientY: 10, pointerId: 1 });
    expect(onJump).toHaveBeenCalledTimes(1);

    const segments = container.querySelectorAll<HTMLButtonElement>(".kx-progress__segment");
    fireEvent.click(segments[2] as HTMLButtonElement, { detail: 1 });

    expect(onJump).toHaveBeenCalledTimes(1);
  });

  it("ends a scrub without jumping on pointercancel", () => {
    const { container, onJump, onScrubEnd } = renderBar({ position: "bottom" });
    const surface = container.querySelector<HTMLElement>(".kx-progress");
    if (surface === null) throw new Error("progress surface not rendered");
    mockRect(surface, 500, 20);

    fireEvent.pointerDown(surface, { clientX: 250, clientY: 10, pointerId: 1 });
    fireEvent.pointerCancel(surface, { pointerId: 1 });

    expect(onJump).not.toHaveBeenCalled();
    expect(onScrubEnd).toHaveBeenCalledTimes(1);
  });
});

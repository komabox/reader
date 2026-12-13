// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToolbarRail } from "./ToolbarRail";

describe("ToolbarRail", () => {
  it("exposes a vertical orientation for the docked rail", () => {
    render(<ToolbarRail />);

    expect(screen.getByRole("toolbar")).toHaveAttribute("aria-orientation", "vertical");
  });

  it("gives every built-in button an accessible name", () => {
    render(<ToolbarRail />);

    for (const name of ["Settings", "Chapters", "Comments", "Enter fullscreen"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("hides the comments button when showComments is false", () => {
    render(<ToolbarRail showComments={false} />);

    expect(screen.queryByRole("button", { name: "Comments" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chapters" })).toBeInTheDocument();
  });

  it("opens panels through onOpen", () => {
    const onOpen = vi.fn();
    render(<ToolbarRail onOpen={onOpen} />);

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Chapters" }));
    fireEvent.click(screen.getByRole("button", { name: "Comments" }));

    expect(onOpen).toHaveBeenNthCalledWith(1, "settings");
    expect(onOpen).toHaveBeenNthCalledWith(2, "chapters");
    expect(onOpen).toHaveBeenNthCalledWith(3, "comments");
  });

  it("renders an optional play/pause control", () => {
    const onTogglePlay = vi.fn();
    const { rerender } = render(<ToolbarRail playing={false} onTogglePlay={onTogglePlay} />);

    const play = screen.getByRole("button", { name: "Play" });
    fireEvent.click(play);
    expect(onTogglePlay).toHaveBeenCalledTimes(1);

    rerender(<ToolbarRail playing onTogglePlay={onTogglePlay} />);
    expect(screen.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true");
  });

  it("renders host extras after the built-in buttons", () => {
    render(<ToolbarRail extra={<button type="button">Bookmark</button>} />);

    const rail = screen.getByRole("toolbar");
    const buttons = rail.querySelectorAll("button");
    expect(Array.from(buttons).at(-1)).toHaveAccessibleName("Bookmark");
  });

  it("calls onFullscreen", () => {
    const onFullscreen = vi.fn();
    render(<ToolbarRail onFullscreen={onFullscreen} />);

    fireEvent.click(screen.getByRole("button", { name: "Enter fullscreen" }));

    expect(onFullscreen).toHaveBeenCalledTimes(1);
  });

  it("swaps to the exit label and shrink icon while fullscreen", () => {
    const onFullscreen = vi.fn();
    render(<ToolbarRail fullscreen onFullscreen={onFullscreen} />);

    const button = screen.getByRole("button", { name: "Exit fullscreen" });
    expect(button).toBeEnabled();

    fireEvent.click(button);
    expect(onFullscreen).toHaveBeenCalledTimes(1);
  });
});

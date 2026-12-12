// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToolbarRail } from "./ToolbarRail";

describe("ToolbarRail", () => {
  it("gives every built-in button an accessible name", () => {
    render(<ToolbarRail />);

    for (const name of [
      "Settings",
      "Chapters",
      "Previous chapter",
      "Next chapter",
      "Comments",
      "Enter fullscreen",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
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

  it("disables missing chapter navigation and calls the handlers otherwise", () => {
    const onPrevChapter = vi.fn();
    const onNextChapter = vi.fn();
    const { rerender } = render(
      <ToolbarRail
        onPrevChapter={onPrevChapter}
        onNextChapter={onNextChapter}
        disabled={{ prevChapter: true, nextChapter: true }}
      />,
    );

    expect(screen.getByRole("button", { name: "Previous chapter" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next chapter" })).toBeDisabled();

    rerender(
      <ToolbarRail
        onPrevChapter={onPrevChapter}
        onNextChapter={onNextChapter}
        disabled={{ prevChapter: false, nextChapter: false }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Previous chapter" }));
    fireEvent.click(screen.getByRole("button", { name: "Next chapter" }));

    expect(onPrevChapter).toHaveBeenCalledTimes(1);
    expect(onNextChapter).toHaveBeenCalledTimes(1);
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
    expect(buttons[buttons.length - 1]).toHaveAccessibleName("Bookmark");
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
    expect(button.querySelector("path")?.getAttribute("d")).toContain("M8 3v3");

    fireEvent.click(button);
    expect(onFullscreen).toHaveBeenCalledTimes(1);
  });
});

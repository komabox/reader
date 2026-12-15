// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import type { MouseEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { ToolbarRail } from "./ToolbarRail";

describe("ToolbarRail", () => {
  it("exposes a vertical orientation for the docked rail", () => {
    render(<ToolbarRail />);

    expect(screen.getByRole("toolbar")).toHaveAttribute("aria-orientation", "vertical");
  });

  it("gives every built-in button an accessible name", () => {
    render(<ToolbarRail />);

    for (const name of ["Settings", "Chapters", "Comments", "Enter fullscreen", "Help"]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("renders host destinations as links when hrefs are supplied", () => {
    render(<ToolbarRail homeHref="/" bookHref="/books/1" />);

    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Book details" })).toHaveAttribute("href", "/books/1");
    expect(screen.queryByRole("button", { name: "Home" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Book details" })).not.toBeInTheDocument();
  });

  it("renders host callbacks as buttons when no href is supplied", () => {
    const onHome = vi.fn();
    const onBook = vi.fn();
    render(<ToolbarRail onHome={onHome} onBook={onBook} />);

    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    fireEvent.click(screen.getByRole("button", { name: "Book details" }));

    expect(onHome).toHaveBeenCalledTimes(1);
    expect(onBook).toHaveBeenCalledTimes(1);
  });

  it("passes link click events to host callbacks so routers can intercept navigation", () => {
    let prevented = false;
    const onHome = vi.fn((event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
      event.preventDefault();
      prevented = event.defaultPrevented;
    });
    render(<ToolbarRail homeHref="/" onHome={onHome} />);

    fireEvent.click(screen.getByRole("link", { name: "Home" }));

    expect(onHome).toHaveBeenCalledTimes(1);
    expect(prevented).toBe(true);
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
    fireEvent.click(screen.getByRole("button", { name: "Help" }));

    expect(onOpen).toHaveBeenNthCalledWith(1, "settings");
    expect(onOpen).toHaveBeenNthCalledWith(2, "chapters");
    expect(onOpen).toHaveBeenNthCalledWith(3, "comments");
    expect(onOpen).toHaveBeenNthCalledWith(4, "shortcuts");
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

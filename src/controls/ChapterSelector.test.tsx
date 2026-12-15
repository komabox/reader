// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChapterSelector } from "./ChapterSelector";

describe("ChapterSelector", () => {
  it("shows the chapter label and wires both chevrons", () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    render(<ChapterSelector label="Ch. 2 / 117" onPrev={onPrev} onNext={onNext} />);

    expect(screen.getByText("Ch. 2 / 117")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous chapter" }));
    fireEvent.click(screen.getByRole("button", { name: "Next chapter" }));

    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("disables directions the chapter does not have", () => {
    render(<ChapterSelector label="Ch. 1" />);

    expect(screen.getByRole("button", { name: "Previous chapter" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next chapter" })).toBeDisabled();
  });

  it("opens the chapter list from the label", () => {
    const onOpenChapters = vi.fn();
    render(<ChapterSelector label="Ch. 2" onOpenChapters={onOpenChapters} />);

    const label = screen.getByRole("button", { name: "Ch. 2" });
    expect(label).toHaveAttribute("aria-haspopup", "dialog");

    fireEvent.click(label);

    expect(onOpenChapters).toHaveBeenCalledTimes(1);
  });

  it("shows a spinner labelled by the loading message while loading", () => {
    render(<ChapterSelector label="Loading chapter…" loading onOpenChapters={() => {}} />);

    const label = screen.getByRole("button", { name: "Loading chapter…" });
    expect(label).toHaveAttribute("title", "Loading chapter…");
    const spinner = label.querySelector(".kx-chapter-selector__spinner");
    expect(spinner).not.toBeNull();
    expect(spinner).toHaveAttribute("aria-hidden", "true");
  });
});

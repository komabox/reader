// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ChapterRef } from "../types";
import { ChapterPanel } from "./ChapterPanel";

const REFS: ChapterRef[] = [
  { id: "c1", number: 1, name: "Chapter 1" },
  { id: "c2", number: 2, name: "Chapter 2" },
  { id: "c3" },
];

describe("ChapterPanel", () => {
  it("renders a titled dialog with a close button", () => {
    render(<ChapterPanel refs={REFS} currentId="c2" onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "Chapters" })).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("heading", { name: "Chapters" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("marks only the current chapter with aria-current", () => {
    render(<ChapterPanel refs={REFS} currentId="c2" onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Chapter 2" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("button", { name: "Chapter 1" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", { name: "c3" })).not.toHaveAttribute("aria-current");
  });

  it("labels entries from number, name and id", () => {
    render(<ChapterPanel refs={REFS} onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Chapter 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "c3" })).toBeInTheDocument();
  });

  it("selects the clicked chapter", () => {
    const onSelect = vi.fn();
    render(<ChapterPanel refs={REFS} currentId="c2" onSelect={onSelect} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Chapter 1" }));

    expect(onSelect).toHaveBeenCalledWith(REFS[0]);
  });

  it("calls onClose from the close button", () => {
    const onClose = vi.fn();
    render(<ChapterPanel refs={REFS} onSelect={vi.fn()} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders a busy status while the list loads", () => {
    render(<ChapterPanel refs={[]} loading onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole("dialog", { name: "Chapters" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
  });

  it("does not render a busy status when loading finishes", () => {
    render(<ChapterPanel refs={REFS} loading={false} onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Chapters" })).not.toHaveAttribute("aria-busy");
  });

  it("uses host copy for the title and close button", () => {
    render(
      <ChapterPanel
        refs={REFS}
        messages={{ chapters: "Chapitres", close: "Fermer" }}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "Chapitres" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });
});

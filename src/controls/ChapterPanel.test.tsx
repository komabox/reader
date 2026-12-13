// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ChapterRef } from "../types";
import { ChapterPanel } from "./ChapterPanel";

const REFS: ChapterRef[] = [
  { id: "c1", number: 1, name: "Chapter 1" },
  { id: "c2", number: 2, name: "Chapter 2" },
  { id: "c3" },
];

function chapterLabels(): string[] {
  return within(screen.getByRole("list"))
    .getAllByRole("button")
    .map((button) => button.textContent?.trim() ?? "");
}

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

  it("renders custom row content while keeping the label as the accessible name", () => {
    const refs: ChapterRef[] = [
      {
        id: "c1",
        number: 1,
        name: "Chapter 1",
        content: (
          <span>
            <strong>Chapter 1</strong> <em>Moon Scan</em>
          </span>
        ),
      },
    ];
    render(<ChapterPanel refs={refs} onSelect={vi.fn()} onClose={vi.fn()} />);

    const button = screen.getByRole("button", { name: "Chapter 1" });
    expect(within(button).getByText("Moon Scan")).toBeInTheDocument();
  });

  it("filters entries by label and shows an empty state", () => {
    render(<ChapterPanel refs={REFS} onSelect={vi.fn()} onClose={vi.fn()} />);

    const search = screen.getByRole("searchbox", { name: "Search chapters" });
    fireEvent.change(search, { target: { value: "chapter 2" } });

    expect(screen.getByRole("button", { name: "Chapter 2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Chapter 1" })).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: "zzz" } });

    expect(screen.getByRole("status")).toHaveTextContent("No chapters match your search.");
    expect(screen.queryByRole("button", { name: "Chapter 2" })).not.toBeInTheDocument();
  });

  it("sorts newest first and toggles to oldest", () => {
    render(<ChapterPanel refs={REFS} onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(chapterLabels()).toEqual(["Chapter 2", "Chapter 1", "c3"]);

    fireEvent.click(screen.getByRole("button", { name: "Newest" }));

    expect(chapterLabels()).toEqual(["Chapter 1", "Chapter 2", "c3"]);
    expect(screen.getByRole("button", { name: "Oldest" })).toBeInTheDocument();
  });

  it("uses host copy for the search, sort and empty state", () => {
    render(
      <ChapterPanel
        refs={REFS}
        onSelect={vi.fn()}
        onClose={vi.fn()}
        messages={{
          chapters: "Chapitres",
          close: "Fermer",
          searchChapters: "Rechercher",
          sortNewest: "Récents",
          sortOldest: "Anciens",
          noChaptersMatch: "Aucun chapitre ne correspond.",
        }}
      />,
    );

    expect(screen.getByRole("searchbox", { name: "Rechercher" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Récents" })).toBeInTheDocument();

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "zzz" } });

    expect(screen.getByRole("status")).toHaveTextContent("Aucun chapitre ne correspond.");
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

  it("marks the dialog busy only while the list loads", () => {
    const { rerender } = render(
      <ChapterPanel refs={[]} loading onSelect={vi.fn()} onClose={vi.fn()} />,
    );

    expect(screen.getByRole("dialog", { name: "Chapters" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();

    rerender(<ChapterPanel refs={REFS} loading={false} onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toBeInTheDocument();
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

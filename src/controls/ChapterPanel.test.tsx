// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChapterRef } from "../types";
import { ChapterPanel } from "./ChapterPanel";

const REFS: ChapterRef[] = [
  { id: "c1", number: 1, name: "Chapter 1" },
  { id: "c2", number: 2, name: "Chapter 2" },
  { id: "c3" },
];

const originalScrollIntoView = Element.prototype.scrollIntoView;
let scrollIntoView: (arg?: boolean | ScrollIntoViewOptions) => void;

const BODY_HEIGHT = 400;
const ROW_HEIGHT = 24;
const ROW_GAP = 8;
const ROW_TOP = 400;
const SCROLL_HEIGHT = 2000;

beforeEach(() => {
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  Element.prototype.scrollIntoView = originalScrollIntoView;
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
  Reflect.deleteProperty(HTMLElement.prototype, "scrollHeight");
});

/**
 * jsdom has no layout: stub the panel body's viewport and stack the rows in DOM
 * order so the component's centring math has something to measure.
 */
function mockPanelGeometry(): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains("kx-panel__body")) {
      return new DOMRect(0, 0, 360, BODY_HEIGHT);
    }
    const rows = Array.from(document.querySelectorAll(".kx-chapter-list__item"));
    const index = rows.indexOf(this);
    // Rows are viewport-relative: they ride up with the body's scroll offset.
    const scrollTop = panelBody().scrollTop;
    const top = index === -1 ? 0 : ROW_TOP + index * (ROW_HEIGHT + ROW_GAP) - scrollTop;
    return new DOMRect(0, top, 360, ROW_HEIGHT);
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => BODY_HEIGHT,
  });
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => SCROLL_HEIGHT,
  });
}

/** Scroll offset that centers the row at `index` in the panel body. */
function centeredScrollTop(index: number): number {
  const maxTop = SCROLL_HEIGHT - BODY_HEIGHT;
  const top = ROW_TOP + index * (ROW_HEIGHT + ROW_GAP) - (BODY_HEIGHT - ROW_HEIGHT) / 2;
  return Math.max(0, Math.min(maxTop, top));
}

function panelBody(): HTMLElement {
  const body = document.querySelector<HTMLElement>(".kx-panel__body");
  if (body === null) throw new Error("panel body not rendered");
  return body;
}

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

  it("uses host order keys for newest and oldest", () => {
    const refs: ChapterRef[] = [
      { id: "ch10", order: 4, number: 10, name: "Ch. 10" },
      { id: "vol5", order: 3, name: "Vol. 5" },
      { id: "ch9", order: 2, number: 9, name: "Ch. 9" },
      { id: "vol4", order: 1, name: "Vol. 4" },
    ];
    render(<ChapterPanel refs={refs} onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(chapterLabels()).toEqual(["Ch. 10", "Vol. 5", "Ch. 9", "Vol. 4"]);

    fireEvent.click(screen.getByRole("button", { name: "Newest" }));

    expect(chapterLabels()).toEqual(["Vol. 4", "Ch. 9", "Vol. 5", "Ch. 10"]);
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

  it("centers the current chapter without scrolling an ancestor", () => {
    mockPanelGeometry();

    render(<ChapterPanel refs={REFS} currentId="c2" onSelect={vi.fn()} onClose={vi.fn()} />);

    // The panel slides in with a transform, so the shell treats it as scrollable
    // overflow; scrollIntoView would shift the stage sideways and snap back.
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(panelBody().scrollTop).toBe(centeredScrollTop(0));
  });

  it("centers the current chapter once the list finishes loading", () => {
    mockPanelGeometry();
    const { rerender } = render(
      <ChapterPanel refs={[]} loading currentId="c2" onSelect={vi.fn()} onClose={vi.fn()} />,
    );

    expect(panelBody().scrollTop).toBe(0);

    rerender(
      <ChapterPanel
        refs={REFS}
        loading={false}
        currentId="c2"
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(panelBody().scrollTop).toBe(centeredScrollTop(0));
  });

  it("follows the current chapter when it changes", () => {
    mockPanelGeometry();
    const { rerender } = render(
      <ChapterPanel refs={REFS} currentId="c1" onSelect={vi.fn()} onClose={vi.fn()} />,
    );

    // Newest first: Chapter 2, Chapter 1, c3.
    expect(panelBody().scrollTop).toBe(centeredScrollTop(1));

    rerender(<ChapterPanel refs={REFS} currentId="c3" onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(panelBody().scrollTop).toBe(centeredScrollTop(2));
  });

  it("does not scroll when the current chapter is not in the list", () => {
    mockPanelGeometry();

    render(<ChapterPanel refs={REFS} currentId="missing" onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(panelBody().scrollTop).toBe(0);
  });

  it("re-centers the current chapter when the sort order changes", () => {
    mockPanelGeometry();
    render(<ChapterPanel refs={REFS} currentId="c1" onSelect={vi.fn()} onClose={vi.fn()} />);

    expect(panelBody().scrollTop).toBe(centeredScrollTop(1));

    fireEvent.click(screen.getByRole("button", { name: "Newest" }));

    // Oldest first: Chapter 1, Chapter 2, c3.
    expect(panelBody().scrollTop).toBe(centeredScrollTop(0));
  });

  it("leaves the list scroll position alone while searching", () => {
    mockPanelGeometry();
    render(<ChapterPanel refs={REFS} currentId="c1" onSelect={vi.fn()} onClose={vi.fn()} />);

    panelBody().scrollTop = 1200;

    fireEvent.change(screen.getByRole("searchbox", { name: "Search chapters" }), {
      target: { value: "chapter" },
    });

    expect(panelBody().scrollTop).toBe(1200);
  });
});

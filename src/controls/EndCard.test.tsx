// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReaderChapter } from "../types";
import { EndCard } from "./EndCard";

function makeChapter(overrides: Partial<ReaderChapter> = {}): ReaderChapter {
  return {
    id: "c2",
    name: "Chapter 2",
    number: 2,
    pages: [],
    prev: { id: "c1", name: "Chapter 1" },
    next: { id: "c3", name: "Chapter 3" },
    ...overrides,
  };
}

function renderCard(
  chapter: ReaderChapter,
  currentPage: number,
  pageCount: number,
  handlers: { onPrev?: (ref: NonNullable<ReaderChapter["prev"]>) => void } = {},
) {
  const onPrev = handlers.onPrev ?? vi.fn();
  const onNext = vi.fn();
  const onDismiss = vi.fn();
  const { rerender, unmount } = render(
    <EndCard
      chapter={chapter}
      currentPage={currentPage}
      pageCount={pageCount}
      onPrev={onPrev}
      onNext={onNext}
      onDismiss={onDismiss}
    />,
  );
  return {
    onPrev,
    onNext,
    onDismiss,
    unmount,
    rerenderCard: (nextPage: number) =>
      rerender(
        <EndCard
          chapter={chapter}
          currentPage={nextPage}
          pageCount={pageCount}
          onPrev={onPrev}
          onNext={onNext}
          onDismiss={onDismiss}
        />,
      ),
  };
}

describe("EndCard", () => {
  it("renders only for a chapter with pages when the last page is active", () => {
    const { rerenderCard, unmount } = renderCard(makeChapter(), 3, 4);

    expect(screen.getByRole("region", { name: "End of chapter" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Chapter 2" })).toBeInTheDocument();

    rerenderCard(2);
    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();

    rerenderCard(0);
    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();

    unmount();
    renderCard(makeChapter({ pages: [] }), 0, 0);
    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();
  });

  it("shows the chapter name, number and volume where available", () => {
    renderCard(makeChapter({ name: "The Duel", number: 7, volume: "2" }), 3, 4);

    expect(screen.getByRole("heading", { name: "The Duel" })).toBeInTheDocument();
    expect(screen.getByText("2 · Chapter 7")).toBeInTheDocument();
  });

  it("falls back to the chapter number and then the id", () => {
    const numberOnly = makeChapter({ number: 9 });
    delete numberOnly.name;

    const { rerender } = render(
      <EndCard
        chapter={numberOnly}
        currentPage={3}
        pageCount={4}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "9" })).toBeInTheDocument();

    const idOnly = makeChapter();
    delete idOnly.name;
    delete idOnly.number;

    rerender(
      <EndCard
        chapter={idOnly}
        currentPage={3}
        pageCount={4}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "c2" })).toBeInTheDocument();
  });

  it("calls onDismiss from the close button", () => {
    const { onDismiss } = renderCard(makeChapter(), 3, 4);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("labels each chapter card with its target chapter", () => {
    renderCard(
      makeChapter({
        prev: { id: "c0" },
        next: { id: "c3", number: 3 },
      }),
      3,
      4,
    );

    expect(screen.getByRole("button", { name: "Prev c0" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next 3" })).toBeEnabled();
  });

  it("disables chapter cards and shows a dash when the matching ref is missing", () => {
    const chapter = makeChapter({ prev: null });
    delete chapter.next;
    renderCard(chapter, 3, 4);

    expect(screen.getByRole("button", { name: /^Prev/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /^Next/ })).toBeDisabled();
    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("passes chapter refs to the navigation callbacks", () => {
    const chapter = makeChapter();
    const { onPrev, onNext } = renderCard(chapter, 3, 4);

    fireEvent.click(screen.getByRole("button", { name: "Prev Chapter 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Next Chapter 3" }));

    expect(onPrev).toHaveBeenCalledWith(chapter.prev);
    expect(onNext).toHaveBeenCalledWith(chapter.next);
  });

  it("wraps a host-supplied card in the end-card shell", () => {
    render(
      <EndCard
        chapter={makeChapter()}
        currentPage={3}
        pageCount={4}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onDismiss={vi.fn()}
        endCard={({ chapter }) => <p>Host ending for {chapter.name}</p>}
      />,
    );

    expect(screen.getByText("Host ending for Chapter 2").closest(".kx-end-card")).not.toBeNull();
  });

  it("uses host copy for the card labels", () => {
    render(
      <EndCard
        chapter={makeChapter()}
        currentPage={3}
        pageCount={4}
        messages={{
          endOfChapter: "Fin du chapitre",
          prevChapterShort: "Préc.",
          nextChapterShort: "Suiv.",
          close: "Fermer",
          chapterNumber: "Chapitre {number}",
        }}
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByRole("region", { name: "Fin du chapitre" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Préc. Chapter 1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Suiv. Chapter 3" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });
});

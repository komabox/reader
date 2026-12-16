// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ChapterRef, ReaderChapter, ReaderSource } from "../types";
import { activeSpread, makeChapter, makeSource, readerRoot } from "../test/readerFixtures";
import { Reader } from "./Reader";

describe("Reader chapters", () => {
  it("loads the chapter list in the chapters panel and requests selections", async () => {
    const refs: ChapterRef[] = [
      { id: "c1", number: 1, name: "Chapter 1" },
      { id: "c2", number: 2, name: "Chapter 2" },
      { id: "c3", number: 3, name: "Chapter 3" },
    ];
    const loadChapterList = vi.fn<NonNullable<ReaderSource["loadChapterList"]>>(async () => refs);
    const onChapterRequest = vi.fn();
    const source = makeSource({ loadChapterList });

    render(
      <Reader
        source={source}
        storage={null}
        initialChapterId="c2"
        onChapterRequest={onChapterRequest}
      />,
    );

    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "c" });
    await screen.findByRole("dialog", { name: "Chapters" });
    expect(loadChapterList).toHaveBeenCalledTimes(1);
    // The panel body is lazily imported; wait for its first row before
    // querying inside the dialog element, which is replaced when it loads.
    await screen.findByRole("button", { name: "Chapter 2" });
    const dialog = screen.getByRole("dialog", { name: "Chapters" });
    expect(within(dialog).getByRole("button", { name: "Chapter 2" })).toHaveAttribute(
      "aria-current",
      "true",
    );

    fireEvent.click(within(dialog).getByRole("button", { name: "Chapter 3" }));

    expect(onChapterRequest).toHaveBeenLastCalledWith(refs[2], "next");
    expect(screen.queryByRole("dialog", { name: "Chapters" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "c" });
    const reopened = await screen.findByRole("dialog", { name: "Chapters" });
    expect(loadChapterList).toHaveBeenCalledTimes(2);

    fireEvent.click(within(reopened).getByRole("button", { name: "Chapter 1" }));

    expect(onChapterRequest).toHaveBeenLastCalledWith(refs[0], "prev");
  });

  it("closes the chapters panel without requesting the already-open chapter", async () => {
    const refs: ChapterRef[] = [
      { id: "c1", number: 1, name: "Chapter 1" },
      { id: "c2", number: 2, name: "Chapter 2" },
    ];
    const loadChapterList = vi.fn<NonNullable<ReaderSource["loadChapterList"]>>(async () => refs);
    const onChapterRequest = vi.fn();
    const source = makeSource({ loadChapterList });

    const { container } = render(
      <Reader
        source={source}
        storage={null}
        initialChapterId="c2"
        onChapterRequest={onChapterRequest}
      />,
    );

    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "c" });
    const dialog = await screen.findByRole("dialog", { name: "Chapters" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Chapter 2" }));

    expect(screen.queryByRole("dialog", { name: "Chapters" })).not.toBeInTheDocument();
    expect(onChapterRequest).not.toHaveBeenCalled();
    expect(readerRoot(container)).not.toHaveAttribute("data-panel");
  });

  it("returns focus to the reader after selecting a chapter so arrows turn pages", async () => {
    const refs: ChapterRef[] = [
      { id: "c1", number: 1, name: "Chapter 1" },
      { id: "c2", number: 2, name: "Chapter 2" },
    ];
    const loadChapterList = vi.fn<NonNullable<ReaderSource["loadChapterList"]>>(async () => refs);
    const onChapterRequest = vi.fn();
    const { container } = render(
      <Reader
        source={makeSource({ loadChapterList })}
        storage={null}
        onChapterRequest={onChapterRequest}
      />,
    );
    await screen.findByAltText("page-1.jpg");

    const segment = await screen.findByRole("button", { name: "Jump to page 1" });
    act(() => {
      segment.focus();
    });
    fireEvent.keyDown(window, { key: "c" });
    await screen.findByRole("dialog", { name: "Chapters" });
    await screen.findByRole("button", { name: "Chapter 2" });
    const dialog = screen.getByRole("dialog", { name: "Chapters" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Chapter 2" }));

    expect(onChapterRequest).toHaveBeenCalledWith(refs[1], "next");
    expect(screen.queryByRole("dialog", { name: "Chapters" })).not.toBeInTheDocument();
    const root = readerRoot(container);
    expect(root).toHaveFocus();
    fireEvent.keyDown(root, { key: "ArrowRight" });
    expect(activeSpread(container)).toBe("1");
  });

  it("renders an empty chapters panel when the chapter list rejects", async () => {
    const loadChapterList = vi.fn<NonNullable<ReaderSource["loadChapterList"]>>(async () => {
      throw new Error("list failed");
    });
    const source = makeSource({ loadChapterList });

    render(<Reader source={source} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "c" });
    const dialog = await screen.findByRole("dialog", { name: "Chapters" });

    await waitFor(() => expect(within(dialog).queryByRole("status")).not.toBeInTheDocument());
    expect(within(dialog).queryByRole("listitem")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Chapter/ })).not.toBeInTheDocument();
  });

  it("opens the chapters panel without a chapter list source", async () => {
    const source = makeSource();

    render(<Reader source={source} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "c" });

    const dialog = await screen.findByRole("dialog", { name: "Chapters" });
    expect(within(dialog).queryByRole("button", { name: /Chapter/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
  });

  it("aborts an in-flight chapter list when the panel closes", async () => {
    let signal: AbortSignal | undefined;
    const loadChapterList = vi.fn<NonNullable<ReaderSource["loadChapterList"]>>(
      (nextSignal) =>
        new Promise<ChapterRef[]>(() => {
          signal = nextSignal;
        }),
    );
    const source = makeSource({ loadChapterList });

    render(<Reader source={source} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "c" });
    await screen.findByRole("dialog", { name: "Chapters" });
    await waitFor(() => expect(signal).toBeDefined());

    fireEvent.keyDown(window, { key: "Escape" });

    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole("dialog", { name: "Chapters" })).not.toBeInTheDocument();
  });

  it("shows a top chapter selector alongside the rail and requests previous or next chapters", async () => {
    const chapter = makeChapter({
      name: "Chapter 2",
      prev: { id: "c1", name: "Chapter 1" },
      next: { id: "c3", name: "Chapter 3" },
    });
    const onChapterRequest = vi.fn();
    const source = makeSource({ loadChapter: vi.fn(async () => chapter) });
    const { container } = render(
      <Reader source={source} storage={null} onChapterRequest={onChapterRequest} />,
    );
    await screen.findByAltText("page-1.jpg");

    // The selector and rail are persistent chrome, visible without a double tap.
    expect(readerRoot(container)).toHaveAttribute("data-chrome", "visible");
    expect(container.querySelector(".kx-toolbar-rail")).not.toBeNull();
    const prev = await screen.findByRole("button", { name: "Previous chapter" });
    const selector = prev.closest(".kx-chapter-selector");
    if (selector === null) throw new Error("chapter selector not rendered");
    expect(within(selector as HTMLElement).getByText("Chapter 2")).toBeInTheDocument();
    expect(prev.closest(".kx-toolbar-rail")).toBeNull();

    fireEvent.click(prev);
    fireEvent.click(screen.getByRole("button", { name: "Next chapter" }));

    expect(onChapterRequest).toHaveBeenNthCalledWith(1, chapter.prev, "prev");
    expect(onChapterRequest).toHaveBeenNthCalledWith(2, chapter.next, "next");

    fireEvent.click(within(selector as HTMLElement).getByRole("button", { name: "Chapter 2" }));
    expect(await screen.findByRole("dialog", { name: "Chapters" })).toBeInTheDocument();

    // Closing the panel leaves both controls in place; only the chrome hides them.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(container.querySelector(".kx-chapter-selector")).not.toBeNull();
    expect(container.querySelector(".kx-toolbar-rail")).not.toBeNull();
  });

  it("shows the requested next chapter label in the selector while it loads", async () => {
    let resolveNext: ((chapter: ReaderChapter) => void) | undefined;
    const firstChapter = makeChapter({
      id: "c1",
      name: "Chapter 1",
      next: { id: "c2", name: "Chapter 2" },
    });
    const loadChapter = vi.fn<ReaderSource["loadChapter"]>(({ chapterId }) =>
      chapterId === "c2"
        ? new Promise<ReaderChapter>((resolve) => {
            resolveNext = resolve;
          })
        : Promise.resolve(firstChapter),
    );
    const onChapterRequest = vi.fn();
    const source = makeSource({ loadChapter });

    const { rerender } = render(
      <Reader source={source} storage={null} chapterId="c1" onChapterRequest={onChapterRequest} />,
    );
    await screen.findByAltText("page-1.jpg");

    fireEvent.click(await screen.findByRole("button", { name: "Next chapter" }));
    expect(onChapterRequest).toHaveBeenCalledWith(firstChapter.next, "next");

    rerender(
      <Reader source={source} storage={null} chapterId="c2" onChapterRequest={onChapterRequest} />,
    );

    const prev = await screen.findByRole("button", { name: "Previous chapter" });
    const selector = prev.closest(".kx-chapter-selector");
    if (selector === null) throw new Error("chapter selector not rendered");
    expect(within(selector as HTMLElement).getByText("Chapter 2")).toBeInTheDocument();
    expect(prev).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next chapter" })).toBeDisabled();

    await act(async () => {
      resolveNext?.(
        makeChapter({ id: "c2", name: "Chapter 2", prev: { id: "c1", name: "Chapter 1" } }),
      );
      await Promise.resolve();
    });

    await screen.findByAltText("page-1.jpg");
    expect(selector).toHaveTextContent("Chapter 2");
    expect(screen.getByRole("button", { name: "Previous chapter" })).toBeEnabled();
  });

  it("labels the chapter selector with the chapter number and name", async () => {
    const chapter = makeChapter({ number: 1, name: "Ichi" });
    const source = makeSource({ loadChapter: vi.fn(async () => chapter) });
    render(<Reader source={source} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    const prev = await screen.findByRole("button", { name: "Previous chapter" });
    const selector = prev.closest(".kx-chapter-selector");
    if (selector === null) throw new Error("chapter selector not rendered");
    expect(within(selector as HTMLElement).getByText("Ch. 1: Ichi")).toBeInTheDocument();
  });

  it("keeps the last spread visible and shows the end-of-chapter card after advancing past it", async () => {
    const chapter = makeChapter({
      prev: { id: "c0", name: "Prologue" },
      next: { id: "c2", name: "Chapter 2" },
    });
    const onChapterRequest = vi.fn();
    const source = makeSource({ loadChapter: vi.fn(async () => chapter) });

    render(<Reader source={source} storage={null} onChapterRequest={onChapterRequest} />);
    await screen.findByAltText("page-1.jpg");

    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();

    fireEvent.click(await screen.findByRole("button", { name: "Jump to page 3" }));

    // Resolve the lazy card chunk so "not rendered" is a real assertion.
    await act(async () => {
      await import("../controls/EndCard");
    });

    // The final spread stays visible; the card is a step after it.
    expect(await screen.findByAltText("page-3.jpg")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowRight" });

    const card = await screen.findByRole("region", { name: "End of chapter" });
    expect(within(card).getByRole("heading", { name: "Chapter 1" })).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Prev Prologue" })).toBeEnabled();
    expect(within(card).getByRole("button", { name: "Next Chapter 2" })).toBeEnabled();

    fireEvent.click(within(card).getByRole("button", { name: "Next Chapter 2" }));
    expect(onChapterRequest).toHaveBeenCalledWith(chapter.next, "next");

    // Back returns to the final spread instead of leaving the chapter.
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();
    expect(screen.getByAltText("page-3.jpg")).toBeInTheDocument();

    // The card can be reopened, and Close hides it without moving the page.
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();
    expect(screen.getByAltText("page-3.jpg")).toBeInTheDocument();
  });

  it("substitutes the host end card slot for the built-in card", async () => {
    const chapter = makeChapter({
      prev: { id: "c0", name: "Prologue" },
      next: { id: "c2", name: "Chapter 2" },
    });
    const endCard = vi.fn(({ chapter: current }: { chapter: ReaderChapter }) => (
      <p>Host ending for {current.name}</p>
    ));
    const source = makeSource({ loadChapter: vi.fn(async () => chapter) });

    render(<Reader source={source} storage={null} slots={{ endCard }} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.click(await screen.findByRole("button", { name: "Jump to page 3" }));
    await act(async () => {
      await import("../controls/EndCard");
    });
    expect(screen.queryByText("Host ending for Chapter 1")).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(await screen.findByText("Host ending for Chapter 1")).toBeInTheDocument();
    expect(screen.getByText("Host ending for Chapter 1").closest(".kx-end-card")).not.toBeNull();
    expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument();
    expect(endCard).toHaveBeenCalledWith(expect.objectContaining({ chapter }));
  });

  it("uses host messages for the chapter search and sort controls", async () => {
    const refs: ChapterRef[] = [
      { id: "c1", number: 1, name: "Chapter 1" },
      { id: "c2", number: 2, name: "Chapter 2" },
    ];
    const loadChapterList = vi.fn<NonNullable<ReaderSource["loadChapterList"]>>(async () => refs);
    const source = makeSource({ loadChapterList });

    render(
      <Reader
        source={source}
        storage={null}
        messages={{ searchChapters: "Rechercher", sortNewest: "Récents", sortOldest: "Anciens" }}
      />,
    );

    await screen.findByAltText("page-1.jpg");
    fireEvent.keyDown(window, { key: "c" });

    const sortButton = await screen.findByRole("button", { name: "Récents" });
    const dialog = screen.getByRole("dialog", { name: "Chapters" });

    expect(within(dialog).getByRole("searchbox", { name: "Rechercher" })).toBeInTheDocument();
    expect(sortButton).toBeInTheDocument();
  });
});

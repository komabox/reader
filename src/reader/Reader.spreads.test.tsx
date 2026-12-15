// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ReaderChapter, ReaderSource } from "../types";
import { makeChapter, makeSource, mockRect } from "../test/readerFixtures";
import { Reader } from "./Reader";

function loadImage(alt: string, width: number, height: number): void {
  const img = screen.getByAltText(alt);
  Object.defineProperty(img, "naturalWidth", { configurable: true, value: width });
  Object.defineProperty(img, "naturalHeight", { configurable: true, value: height });
  fireEvent.load(img);
}

function pageNumbers(container: HTMLElement, spreadIndex: number): (string | null)[] {
  const spread = container.querySelector(`[data-spread="${spreadIndex}"]`);
  return Array.from(spread?.querySelectorAll(".kx-page") ?? []).map((page) =>
    page.getAttribute("data-page"),
  );
}

describe("Reader double-page spread detection", () => {
  it("gives a measured landscape page its own spread without emitting a page change", async () => {
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader source={makeSource()} storage={null} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-2.jpg");
    expect(container.querySelectorAll(".kx-spread")).toHaveLength(2);

    loadImage("page-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    expect(pageNumbers(container, 0)).toEqual(["1"]);
    expect(pageNumbers(container, 1)).toEqual(["2"]);
    expect(pageNumbers(container, 2)).toEqual(["3", "4"]);
    const landscapeBox = container.querySelector<HTMLElement>('[data-spread="1"] .kx-page');
    expect(landscapeBox?.style.aspectRatio).toBe("1600/800");
    expect(container.querySelector('[data-spread="0"]')).toHaveAttribute("data-active", "true");
    expect(onPageChange).not.toHaveBeenCalled();

    // Duplicate load events must keep the same grouping.
    loadImage("page-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("keeps the current page while a later landscape page splits its spread", async () => {
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader source={makeSource()} storage={null} page={2} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-4.jpg");
    expect(pageNumbers(container, 1)).toEqual(["3", "4"]);

    loadImage("page-4.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    expect(pageNumbers(container, 0)).toEqual(["1", "2"]);
    expect(pageNumbers(container, 1)).toEqual(["3"]);
    expect(pageNumbers(container, 2)).toEqual(["4"]);
    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("merges measured landscape pages with offsetDoublePage and RTL", async () => {
    const { container } = render(
      <Reader
        source={makeSource()}
        storage={null}
        settings={{ mode: "double", offsetDoublePage: true, direction: "rtl" }}
      />,
    );

    await screen.findByAltText("page-2.jpg");
    expect(pageNumbers(container, 1)).toEqual(["3", "2"]);

    loadImage("page-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    expect(pageNumbers(container, 0)).toEqual(["1"]);
    expect(pageNumbers(container, 1)).toEqual(["2"]);
    expect(pageNumbers(container, 2)).toEqual(["4", "3"]);
  });

  it("does not emit onPageChange when regrouping starts from the second page of a spread", async () => {
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader source={makeSource()} storage={null} initialPage={1} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-2.jpg");
    expect(pageNumbers(container, 0)).toEqual(["1", "2"]);

    loadImage("page-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));
    expect(pageNumbers(container, 1)).toEqual(["2"]);
    expect(onPageChange).not.toHaveBeenCalled();

    const stage = container.querySelector<HTMLElement>(".kx-paged");
    if (stage === null) throw new Error("paged stage not rendered");
    mockRect(stage, 900, 600);
    fireEvent.click(stage, { clientX: 90, detail: 1 });

    expect(onPageChange).toHaveBeenCalledWith(0, expect.objectContaining({ id: "c1" }));
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });

  it("does not emit onPageChange when a controlled page on the second half is regrouped", async () => {
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader source={makeSource()} storage={null} page={1} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-2.jpg");
    loadImage("page-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    expect(pageNumbers(container, 1)).toEqual(["2"]);
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("does not animate, remount, or re-announce when an earlier spread splits", async () => {
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader source={makeSource()} storage={null} page={2} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-2.jpg");
    const activeImg = screen.getByAltText("page-3.jpg");
    const announcer = container.querySelector<HTMLElement>('[data-kx-announcer="true"]');
    expect(announcer?.textContent).toBe("");
    expect(pageNumbers(container, 1)).toEqual(["3", "4"]);

    loadImage("page-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    expect(pageNumbers(container, 2)).toEqual(["3", "4"]);
    expect(container.querySelector('[data-spread="2"]')).toHaveAttribute("data-active", "true");
    const stage = container.querySelector<HTMLElement>(".kx-paged");
    expect(stage?.style.getPropertyValue("--kx-turn-start")).toBe("");
    expect(container.querySelector("[data-transition]")).toBeNull();
    expect(screen.getByAltText("page-3.jpg")).toBe(activeImg);
    expect(container.querySelector<HTMLElement>('[data-kx-announcer="true"]')?.textContent).toBe(
      "",
    );
    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("keeps the end card open when an earlier spread splits", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    await act(async () => {
      await import("../controls/EndCard");
    });

    fireEvent.click(await screen.findByRole("button", { name: "Jump to page 3" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(await screen.findByRole("region", { name: "End of chapter" })).toBeInTheDocument();

    loadImage("page-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    expect(screen.getByRole("region", { name: "End of chapter" })).toBeInTheDocument();
    expect(container.querySelector('[data-spread="2"]')).toHaveAttribute("data-active", "true");
  });

  it("closes the end card when the last spread splits into an unread spread", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-4.jpg");
    await act(async () => {
      await import("../controls/EndCard");
    });

    fireEvent.click(await screen.findByRole("button", { name: "Jump to page 3" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(await screen.findByRole("region", { name: "End of chapter" })).toBeInTheDocument();

    loadImage("page-4.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    expect(pageNumbers(container, 1)).toEqual(["3"]);
    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "End of chapter" })).not.toBeInTheDocument(),
    );
  });

  it("does not reuse measurements from a previous chapter", async () => {
    const loadChapter = vi.fn<ReaderSource["loadChapter"]>(async ({ chapterId }) => {
      const id = chapterId ?? "c1";
      const prefix = id === "c2" ? "b" : "a";
      const chapter: ReaderChapter = makeChapter({
        id,
        pages: Array.from({ length: 4 }, (_, index) => ({
          index,
          name: `${prefix}-${index + 1}.jpg`,
        })),
      });
      return chapter;
    });
    const source = makeSource({ loadChapter });
    const { container, rerender } = render(
      <Reader source={source} storage={null} chapterId="c1" />,
    );

    await screen.findByAltText("a-2.jpg");
    loadImage("a-2.jpg", 1600, 800);
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(3));

    rerender(<Reader source={source} storage={null} chapterId="c2" />);
    await screen.findByAltText("b-1.jpg");
    await waitFor(() => expect(container.querySelectorAll(".kx-spread")).toHaveLength(2));
    expect(pageNumbers(container, 0)).toEqual(["1", "2"]);
  });
});

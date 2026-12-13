// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReaderChapter, ReaderSource } from "../types";
import { Reader } from "./Reader";

function makeChapter(overrides: Partial<ReaderChapter> = {}): ReaderChapter {
  return {
    id: "c1",
    name: "Chapter 1",
    pages: Array.from({ length: 4 }, (_, index) => ({
      index,
      name: `page-${index + 1}.jpg`,
    })),
    ...overrides,
  };
}

function makeSource(overrides: Partial<ReaderSource> = {}): ReaderSource {
  return {
    loadChapter: vi.fn<ReaderSource["loadChapter"]>(async ({ chapterId }) =>
      makeChapter(chapterId === undefined ? {} : { id: chapterId }),
    ),
    resolvePageUrl: (page) => `/pages/${page.name}`,
    fetchPage: async () => new Blob(["page"], { type: "image/jpeg" }),
    ...overrides,
  };
}

function readerRoot(container: HTMLElement): HTMLElement {
  const root = container.querySelector<HTMLElement>(".kx-reader");
  if (root === null) throw new Error("reader root not rendered");
  return root;
}

function getStage(container: HTMLElement): HTMLElement {
  const stage = container.querySelector<HTMLElement>(".kx-paged");
  if (stage === null) throw new Error("paged stage not rendered");
  return stage;
}

function activeSpread(container: HTMLElement): string | null {
  return (
    container.querySelector<HTMLElement>('[data-spread][data-active="true"]')?.dataset.spread ??
    null
  );
}

function mockRect(element: Element, width: number, height: number): void {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect);
}

function swipe(
  stage: HTMLElement,
  from: { x: number; y: number },
  to: { x: number; y: number },
  pointerId = 1,
): void {
  fireEvent.pointerDown(stage, {
    pointerId,
    clientX: from.x,
    clientY: from.y,
    button: 0,
  });
  fireEvent.pointerUp(stage, {
    pointerId,
    clientX: to.x,
    clientY: to.y,
    button: 0,
  });
}

function tap(stage: HTMLElement, clientX: number, pointerId = 1): void {
  fireEvent.pointerDown(stage, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.pointerUp(stage, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.click(stage, { clientX, detail: 1 });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Reader keyboard navigation", () => {
  it("advances with ArrowRight and goes back with ArrowLeft in double mode", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    expect(activeSpread(container)).toBe("0");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(activeSpread(container)).toBe("1");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(activeSpread(container)).toBe("0");
  });

  it("advances with ArrowLeft when the direction is rtl", async () => {
    const { container } = render(
      <Reader source={makeSource()} storage={null} settings={{ direction: "rtl" }} />,
    );
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(activeSpread(container)).toBe("1");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(activeSpread(container)).toBe("0");
  });

  it("ignores keys while focus is in a form field supplied by the host", async () => {
    const { container } = render(
      <Reader
        source={makeSource()}
        storage={null}
        slots={{
          header: (
            <select aria-label="Layout" defaultValue="double">
              <option value="double">Double</option>
              <option value="single">Single</option>
            </select>
          ),
        }}
      />,
    );
    await screen.findByAltText("page-1.jpg");

    const select = screen.getByRole("combobox");
    select.focus();
    fireEvent.keyDown(select, { key: "ArrowRight" });

    expect(activeSpread(container)).toBe("0");
  });

  it("turns a page on Space and prevents the browser default", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    const event = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(window, event);

    expect(event.defaultPrevented).toBe(true);
    expect(activeSpread(container)).toBe("1");
  });

  it("leaves Space and arrows to a focused control", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    const segment = screen.getByRole("button", { name: "Jump to page 1" });
    segment.focus();

    const space = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(segment, space);
    expect(space.defaultPrevented).toBe(false);

    const arrow = new KeyboardEvent("keydown", {
      key: "ArrowRight",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(segment, arrow);

    expect(activeSpread(container)).toBe("0");
  });

  it("does not swallow Escape without a panel but closes an open panel", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    const idle = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(window, idle);
    expect(idle.defaultPrevented).toBe(false);
    expect(root).not.toHaveAttribute("data-panel");

    tap(stage, 450, 1);
    tap(stage, 450, 2);
    expect(root).toHaveAttribute("data-panel", "rail");

    const open = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(window, open);
    expect(open.defaultPrevented).toBe(true);
    expect(root).not.toHaveAttribute("data-panel");
  });
});

describe("Reader pointer navigation", () => {
  it("turns pages from the left and right thirds", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    tap(stage, 810);
    expect(activeSpread(container)).toBe("1");

    tap(stage, 90, 2);
    expect(activeSpread(container)).toBe("0");
  });

  it("toggles chrome on a single middle tap after the double-tap delay", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    vi.useFakeTimers();
    try {
      fireEvent.click(stage, { clientX: 450, detail: 1 });
      expect(root).toHaveAttribute("data-chrome", "visible");

      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(root).toHaveAttribute("data-chrome", "hidden");

      // The progress track is not part of the auto-hiding chrome: it stays in
      // the DOM outside `.kx-chrome`, so it is visible and interactive.
      const progress = container.querySelector(".kx-progress");
      expect(progress).not.toBeNull();
      expect(progress?.closest(".kx-chrome")).toBeNull();
      expect(screen.getByRole("button", { name: "Jump to page 1" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens the toolbar rail on a double middle tap without a duplicate single action", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    vi.useFakeTimers();
    try {
      tap(stage, 450, 1);
      tap(stage, 450, 2);

      expect(root).toHaveAttribute("data-panel", "rail");
      // The rail is a lazy chunk, so let its module promise settle.
      await act(async () => {});
      expect(container.querySelector(".kx-toolbar-rail")).not.toBeNull();

      // The first tap's pending single must have been cancelled; advancing the
      // full window must not toggle chrome a second time.
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(root).toHaveAttribute("data-panel", "rail");
      expect(root).toHaveAttribute("data-chrome", "visible");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps shortcuts live with the rail open and closes it with a second double tap", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    tap(stage, 450, 1);
    tap(stage, 450, 2);
    expect(root).toHaveAttribute("data-panel", "rail");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(activeSpread(container)).toBe("1");
    expect(root).toHaveAttribute("data-panel", "rail");

    tap(stage, 450, 1);
    tap(stage, 450, 2);
    expect(root).not.toHaveAttribute("data-panel");
  });

  it("shows the chrome again when the rail opens from a hidden state", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    vi.useFakeTimers();
    try {
      fireEvent.click(stage, { clientX: 450, detail: 1 });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(root).toHaveAttribute("data-chrome", "hidden");

      tap(stage, 450, 1);
      tap(stage, 450, 2);

      expect(root).toHaveAttribute("data-panel", "rail");
      expect(root).toHaveAttribute("data-chrome", "visible");

      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(root).toHaveAttribute("data-chrome", "visible");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels a pending middle tap when a swipe begins", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    vi.useFakeTimers();
    try {
      fireEvent.click(stage, { clientX: 450, detail: 1 });
      swipe(stage, { x: 300, y: 100 }, { x: 100, y: 102 });

      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(root).toHaveAttribute("data-chrome", "visible");
      expect(activeSpread(container)).toBe("1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns a page on a leftward swipe and suppresses the follow-up click", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    swipe(stage, { x: 300, y: 100 }, { x: 200, y: 102 });
    expect(activeSpread(container)).toBe("1");

    // The browser's synthesized click after the swipe would land in the left
    // third and turn back if the swipe did not suppress it.
    fireEvent.click(stage, { clientX: 200, detail: 1 });
    expect(activeSpread(container)).toBe("1");
  });

  it("ignores swipes when swipeToTurnPages is off while taps still work", async () => {
    const { container } = render(
      <Reader source={makeSource()} storage={null} settings={{ swipeToTurnPages: false }} />,
    );
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    swipe(stage, { x: 300, y: 100 }, { x: 200, y: 102 });
    expect(activeSpread(container)).toBe("0");

    fireEvent.click(stage, { clientX: 200, detail: 1 });
    expect(activeSpread(container)).toBe("0");

    tap(stage, 810, 2);
    expect(activeSpread(container)).toBe("1");
  });
});

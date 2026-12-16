// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activeSpread,
  flushPromises,
  getStage,
  makeSource,
  mockRect,
  readerRoot,
  swipe,
  tap,
} from "../test/readerFixtures";
import { Reader } from "./Reader";

afterEach(() => {
  vi.useRealTimers();
});

function reportPortraitSize(alt: string): void {
  const img = screen.getByAltText(alt);
  Object.defineProperty(img, "naturalWidth", { configurable: true, value: 900 });
  Object.defineProperty(img, "naturalHeight", { configurable: true, value: 1300 });
  fireEvent.load(img);
}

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

  it("leaves Space and arrows to a focused progress segment", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    const segment = screen.getByRole("button", { name: "Jump to page 1" });
    act(() => {
      segment.focus();
    });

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

  it("turns pages with arrows while a toolbar button keeps focus and Space", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    const gear = await screen.findByRole("button", { name: "Settings" });
    act(() => {
      gear.focus();
    });

    fireEvent.keyDown(gear, { key: "ArrowRight" });
    expect(activeSpread(container)).toBe("1");

    const space = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(gear, space);
    expect(space.defaultPrevented).toBe(false);
    expect(activeSpread(container)).toBe("1");
  });

  it("does not swallow Escape without a panel but closes an open panel", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const root = readerRoot(container);

    const idle = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    fireEvent(window, idle);
    expect(idle.defaultPrevented).toBe(false);
    expect(root).not.toHaveAttribute("data-panel");

    fireEvent.keyDown(window, { key: "s" });
    await screen.findByRole("dialog", { name: "Settings" });
    expect(root).toHaveAttribute("data-panel", "settings");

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

  it("ignores a single middle tap", async () => {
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

      expect(root).toHaveAttribute("data-chrome", "visible");
    } finally {
      vi.useRealTimers();
    }
  });

  it("toggles the chrome on a double middle tap without a duplicate single action", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    vi.useFakeTimers();
    try {
      tap(stage, 450, 1);
      tap(stage, 450, 2);

      expect(root).toHaveAttribute("data-chrome", "hidden");
      // The rail is a lazy chunk, so let its module promise settle.
      await act(async () => {});
      expect(container.querySelector(".kx-toolbar-rail")).not.toBeNull();

      // The first tap's pending single must have been cancelled; advancing the
      // full window must not toggle chrome a second time.
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(root).toHaveAttribute("data-chrome", "hidden");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps shortcuts live while the chrome is hidden and restores it with a second double tap", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    const root = readerRoot(container);
    mockRect(stage, 900, 600);

    tap(stage, 450, 1);
    tap(stage, 450, 2);
    expect(root).toHaveAttribute("data-chrome", "hidden");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(activeSpread(container)).toBe("1");
    expect(root).toHaveAttribute("data-chrome", "hidden");

    // The progress track stays outside the chrome and remains interactive.
    const progress = container.querySelector(".kx-progress");
    expect(progress).not.toBeNull();
    expect(progress?.closest(".kx-chrome")).toBeNull();
    expect(screen.getByRole("button", { name: "Jump to page 3" })).toBeInTheDocument();

    tap(stage, 450, 1);
    tap(stage, 450, 2);
    expect(root).toHaveAttribute("data-chrome", "visible");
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

  it("slides a tap turn by default and settles afterwards", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    vi.useFakeTimers();
    try {
      tap(stage, 810);

      expect(activeSpread(container)).toBe("1");
      expect(container.querySelector('[data-spread="0"]')).toHaveAttribute(
        "data-transition",
        "out-next",
      );

      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(container.querySelector("[data-transition]")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the slide when a newly mounted page reports its size mid-turn", async () => {
    const { container } = render(
      <Reader source={makeSource()} storage={null} defaultSettings={{ mode: "single" }} />,
    );
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    // The visible page reports its size before the first turn.
    reportPortraitSize("page-1.jpg");

    vi.useFakeTimers();
    try {
      tap(stage, 810);
      expect(activeSpread(container)).toBe("1");
      expect(container.querySelector('[data-spread="0"]')).toHaveAttribute(
        "data-transition",
        "out-next",
      );

      // The first turn mounts spread 3, whose portrait page reports its size
      // without changing the grouping.
      await flushPromises();
      reportPortraitSize("page-4.jpg");

      expect(container.querySelector('[data-spread="0"]')).toHaveAttribute(
        "data-transition",
        "out-next",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("turns instantly when pageTurnAnimation is off", async () => {
    const { container } = render(
      <Reader source={makeSource()} storage={null} settings={{ pageTurnAnimation: false }} />,
    );
    await screen.findByAltText("page-1.jpg");
    const stage = getStage(container);
    mockRect(stage, 900, 600);

    tap(stage, 810);

    expect(activeSpread(container)).toBe("1");
    expect(container.querySelector("[data-transition]")).toBeNull();
  });
});

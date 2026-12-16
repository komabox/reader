// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  activeSpread,
  findObserver,
  getStage,
  makeSource,
  mockRect,
  readerRoot,
  useTestIntersectionObserver,
} from "../test/readerFixtures";
import { Reader } from "./Reader";

describe("Reader progress", () => {
  it("emits controlled page turns even when the page prop is not updated", async () => {
    const source = makeSource();
    const onPageChange = vi.fn();
    const { container, rerender } = render(
      <Reader
        source={source}
        storage={null}
        page={0}
        settings={{ mode: "single" }}
        onPageChange={onPageChange}
      />,
    );

    await screen.findByAltText("page-1.jpg");
    expect(onPageChange).not.toHaveBeenCalled();

    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.click(stage, { clientX: 810, detail: 1 });

    expect(onPageChange).toHaveBeenCalledWith(1, expect.objectContaining({ id: "c1" }));
    expect(onPageChange).toHaveBeenCalledTimes(1);

    rerender(
      <Reader
        source={source}
        storage={null}
        page={1}
        settings={{ mode: "single" }}
        onPageChange={onPageChange}
      />,
    );

    expect(onPageChange).toHaveBeenCalledTimes(1);

    await act(async () => {});
  });

  it("emits onPageChange with the reading page when turning pages", async () => {
    const onPageChange = vi.fn();
    const source = makeSource();
    const { container } = render(
      <Reader source={source} storage={null} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-1.jpg");
    expect(onPageChange).not.toHaveBeenCalled();

    const stage = getStage(container);
    mockRect(stage, 900, 600);

    fireEvent.click(stage, { clientX: 810, detail: 1 });

    expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");
  });

  it("honours a controlled page and emits when it syncs", async () => {
    const source = makeSource();
    const onPageChange = vi.fn();
    const { container, rerender } = render(
      <Reader source={source} storage={null} page={0} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-1.jpg");
    expect(container.querySelector('[data-spread="0"]')).toHaveAttribute("data-active", "true");
    expect(onPageChange).not.toHaveBeenCalled();

    rerender(<Reader source={source} storage={null} page={2} onPageChange={onPageChange} />);

    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");
    expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
  });

  it("jumps from the progress bar and emits once for uncontrolled and controlled pages", async () => {
    const source = makeSource();

    const uncontrolled = vi.fn();
    const first = render(<Reader source={source} storage={null} onPageChange={uncontrolled} />);
    await screen.findByAltText("page-1.jpg");
    expect(first.container.querySelector('[data-spread="0"]')).toHaveAttribute(
      "data-active",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    expect(first.container.querySelector('[data-spread="1"]')).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(uncontrolled).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(uncontrolled).toHaveBeenCalledTimes(1);
    first.unmount();

    const controlled = vi.fn();
    const second = render(
      <Reader source={source} storage={null} page={0} onPageChange={controlled} />,
    );
    await screen.findByAltText("page-1.jpg");

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    expect(controlled).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(controlled).toHaveBeenCalledTimes(1);

    second.rerender(<Reader source={source} storage={null} page={2} onPageChange={controlled} />);

    expect(second.container.querySelector('[data-spread="1"]')).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(controlled).toHaveBeenCalledTimes(1);
  });

  it("keeps arrow paging after a pointer click on a progress segment", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    const segment = await screen.findByRole("button", { name: "Jump to page 1" });
    const progress = container.querySelector<HTMLElement>(".kx-progress");
    if (progress === null) throw new Error("progress bar not rendered");
    mockRect(progress, 400, 20);
    // Browsers focus the segment on pointer down.
    act(() => {
      segment.focus();
    });
    fireEvent.pointerDown(segment, { pointerId: 1, clientX: 50, clientY: 10, button: 0 });
    fireEvent.pointerUp(segment, { pointerId: 1, clientX: 50, clientY: 10, button: 0 });
    fireEvent.click(segment, { clientX: 50, detail: 1 });

    const root = readerRoot(container);
    expect(root).toHaveFocus();
    fireEvent.keyDown(root, { key: "ArrowRight" });
    expect(activeSpread(container)).toBe("1");
  });

  it("updates the page when the strip reports a new topmost page", async () => {
    useTestIntersectionObserver();
    const source = makeSource();
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader
        source={source}
        storage={null}
        page={0}
        settings={{ mode: "strip" }}
        onPageChange={onPageChange}
      />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    expect(onPageChange).not.toHaveBeenCalled();

    const load = findObserver("2500px 0px");
    const viewport = findObserver("-1px 0px 0px 0px");
    const first = container.querySelector('.kx-strip-page[data-page="1"]');
    const third = container.querySelector('.kx-strip-page[data-page="3"]');
    if (first === null || third === null) throw new Error("strip pages not rendered");

    // Mounting the first page in the prefetch margin must not report it as visible.
    act(() => {
      load.emit([{ target: first, isIntersecting: true }]);
    });
    expect(onPageChange).not.toHaveBeenCalled();

    act(() => {
      viewport.emit([
        { target: first, isIntersecting: false },
        { target: third, isIntersecting: true },
      ]);
    });
    await waitFor(() =>
      expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" })),
    );

    // Scrolling back to the still-stale controlled page must report legitimately.
    act(() => {
      viewport.emit([
        { target: third, isIntersecting: false },
        { target: first, isIntersecting: true },
      ]);
    });
    await waitFor(() =>
      expect(onPageChange).toHaveBeenCalledWith(0, expect.objectContaining({ id: "c1" })),
    );
    expect(onPageChange).toHaveBeenCalledTimes(2);
  });
});

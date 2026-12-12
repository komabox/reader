// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

let fullscreenElement: Element | null = null;
let exitFullscreenMock: ReturnType<typeof vi.fn>;
const fullscreenElementDescriptor = Object.getOwnPropertyDescriptor(document, "fullscreenElement");
const exitFullscreenDescriptor = Object.getOwnPropertyDescriptor(document, "exitFullscreen");

function syncFullscreen(element: Element | null): void {
  fullscreenElement = element;
  act(() => {
    fireEvent(document, new Event("fullscreenchange"));
  });
}

function mockRequestFullscreen(root: HTMLElement): ReturnType<typeof vi.fn> {
  const request = vi.fn(async () => {
    syncFullscreen(root);
  });
  Object.defineProperty(root, "requestFullscreen", {
    configurable: true,
    value: request,
  });
  return request;
}

beforeEach(() => {
  fullscreenElement = null;
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => fullscreenElement,
  });
  exitFullscreenMock = vi.fn(async () => {
    syncFullscreen(null);
  });
  Object.defineProperty(document, "exitFullscreen", {
    configurable: true,
    value: exitFullscreenMock,
  });
});

afterEach(() => {
  if (fullscreenElementDescriptor === undefined) {
    Reflect.deleteProperty(document, "fullscreenElement");
  } else {
    Object.defineProperty(document, "fullscreenElement", fullscreenElementDescriptor);
  }
  if (exitFullscreenDescriptor === undefined) {
    Reflect.deleteProperty(document, "exitFullscreen");
  } else {
    Object.defineProperty(document, "exitFullscreen", exitFullscreenDescriptor);
  }
});

describe("Reader panels", () => {
  it("opens settings as a modal dialog and moves focus inside", async () => {
    render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "s" });

    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes a panel with Escape and restores the previously focused element", async () => {
    render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    const trigger = screen.getByRole("button", { name: "Jump to page 1" });
    trigger.focus();
    fireEvent.keyDown(window, { key: "s" });
    expect(await screen.findByRole("dialog", { name: "Settings" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes a panel when its scrim is clicked", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "s" });
    expect(await screen.findByRole("dialog", { name: "Settings" })).toBeInTheDocument();

    const scrim = container.querySelector<HTMLElement>(".kx-scrim");
    if (scrim === null) throw new Error("scrim not rendered");
    fireEvent.click(scrim);

    expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("opens the shortcut sheet with ? and closes it with Escape", async () => {
    render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "?" });

    const dialog = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("table")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).not.toBeInTheDocument();
  });

  it("renders host comments in the comments panel", async () => {
    render(
      <Reader source={makeSource()} storage={null} slots={{ comments: <p>Host discussion</p> }} />,
    );
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "m" });

    const dialog = await screen.findByRole("dialog", { name: "Comments" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByText("Host discussion")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Comments" })).not.toBeInTheDocument();
  });

  it("renders an empty comments panel when the host supplies no slot", async () => {
    render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "m" });

    const dialog = await screen.findByRole("dialog", { name: "Comments" });
    expect(within(dialog).queryByText(/Host discussion/)).not.toBeInTheDocument();
  });

  it("wires the rail fullscreen button to the fullscreen helpers", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const stage = container.querySelector<HTMLElement>(".kx-paged");
    if (stage === null) throw new Error("paged stage not rendered");
    mockRect(stage, 900, 600);
    fireEvent.click(stage, { clientX: 450, detail: 1 });
    fireEvent.click(stage, { clientX: 450, detail: 2 });

    const request = mockRequestFullscreen(readerRoot(container));
    const button = screen.getByRole("button", { name: "Enter fullscreen" });
    expect(button).toBeEnabled();
    fireEvent.click(button);

    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Exit fullscreen" })).toBeInTheDocument(),
    );
  });

  it("toggles fullscreen with F and updates the tracked state", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const root = readerRoot(container);
    const request = mockRequestFullscreen(root);

    fireEvent.keyDown(window, { key: "f" });

    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(root).toHaveAttribute("data-fullscreen", "true"));

    fireEvent.keyDown(window, { key: "f" });

    await waitFor(() => expect(exitFullscreenMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(root).not.toHaveAttribute("data-fullscreen"));
  });

  it("exits fullscreen before closing an open panel on Escape", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");
    const root = readerRoot(container);

    fireEvent.keyDown(window, { key: "s" });
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    syncFullscreen(root);
    expect(root).toHaveAttribute("data-fullscreen", "true");

    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => expect(exitFullscreenMock).toHaveBeenCalledTimes(1));
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(root).not.toHaveAttribute("data-fullscreen"));

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("shows an inline alert when the rotation lock fails and clears it when disabled", async () => {
    const lock = vi.fn(async () => {
      throw new Error("denied");
    });
    vi.stubGlobal("screen", {
      orientation: { type: "portrait-primary", lock },
    });
    render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "s" });
    const checkbox = await screen.findByRole("checkbox", { name: "Lock rotation" });
    fireEvent.click(checkbox);

    await waitFor(() => expect(lock).toHaveBeenCalledWith("portrait-primary"));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't lock the screen orientation");
    expect(alert).toHaveTextContent("denied");

    fireEvent.click(checkbox);
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("falls back to a portrait rotation lock when the orientation type is missing", async () => {
    const lock = vi.fn(async () => {});
    vi.stubGlobal("screen", { orientation: { lock } });
    render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "s" });
    const checkbox = await screen.findByRole("checkbox", { name: "Lock rotation" });
    fireEvent.click(checkbox);

    await waitFor(() => expect(lock).toHaveBeenCalledWith("portrait"));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

function announcer(container: HTMLElement): HTMLElement {
  const region = container.querySelector<HTMLElement>('[data-kx-announcer="true"]');
  if (region === null) throw new Error("announcer region not rendered");
  return region;
}

function accessibleName(element: Element): string {
  const label = element.getAttribute("aria-label");
  if (label !== null && label.trim().length > 0) return label.trim();
  return (element.textContent ?? "").trim();
}

function expectsNamedControls(scope: ParentNode): void {
  const controls = Array.from(scope.querySelectorAll("button"));
  expect(controls.length).toBeGreaterThan(0);
  for (const control of controls) {
    expect(accessibleName(control).length).toBeGreaterThan(0);
  }
}

/** Replace the shared matchMedia stub with one that reports a fixed match. */
function stubReducedMotion(matches: boolean): void {
  const media = {
    matches,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  };
  vi.stubGlobal("matchMedia", (query: string) => ({ ...media, media: query }));
}

/** Flush pending promise chains while fake timers are installed. */
async function flushPromises(): Promise<void> {
  await act(async () => {
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
  });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Reader accessibility", () => {
  it("labels the reader region from messages", async () => {
    render(
      <Reader source={makeSource()} storage={null} messages={{ readerRegion: "Bande dessinée" }} />,
    );
    await screen.findByAltText("page-1.jpg");

    const root = screen.getByRole("region", { name: "Bande dessinée" });
    expect(root).toHaveClass("kx-reader");
  });

  it("announces the current page from a visually hidden polite live region", async () => {
    const { container } = render(
      <Reader source={makeSource()} storage={null} settings={{ mode: "single" }} />,
    );
    await screen.findByAltText("page-1.jpg");

    const region = announcer(container);
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveAttribute("aria-atomic", "true");
    expect(region).toHaveClass("kx-sr-only");
    expect(region).toHaveTextContent("");

    fireEvent.keyDown(window, { key: "ArrowRight" });

    expect(region.textContent).toContain("Page 2 of 4");
  });

  it("announces a controlled page change", async () => {
    const source = makeSource();
    const { container, rerender } = render(
      <Reader source={source} storage={null} page={0} settings={{ mode: "single" }} />,
    );
    await screen.findByAltText("page-1.jpg");

    expect(announcer(container)).toHaveTextContent("");

    rerender(<Reader source={source} storage={null} page={2} settings={{ mode: "single" }} />);

    // The announcement is derived from the same page prop that drives the view.
    await waitFor(() => expect(announcer(container).textContent).toContain("Page 3 of 4"));
  });

  it("gives every toolbar and panel control a non-empty accessible name", async () => {
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "s" });
    const settings = await screen.findByRole("dialog", { name: "Settings" });
    expectsNamedControls(settings);

    const rail = container.querySelector<HTMLElement>(".kx-toolbar-rail");
    if (rail === null) throw new Error("toolbar rail not rendered");
    expectsNamedControls(rail);

    // Every progress segment is reachable by name too.
    expectsNamedControls(container.querySelector<HTMLElement>(".kx-progress") ?? container);

    fireEvent.keyDown(window, { key: "Escape" });

    for (const [key, name] of [
      ["c", "Chapters"],
      ["m", "Comments"],
      ["?", "Keyboard shortcuts"],
    ] as const) {
      fireEvent.keyDown(window, { key });
      const dialog = await screen.findByRole("dialog", { name });
      expectsNamedControls(dialog);
      if (within(dialog).queryByRole("button", { name: "Close" }) === null) {
        throw new Error(`${name} panel is missing a labelled close control`);
      }
      const railInPanel = container.querySelector<HTMLElement>(".kx-toolbar-rail");
      if (railInPanel !== null) expectsNamedControls(railInPanel);
      fireEvent.keyDown(window, { key: "Escape" });
    }
  });

  it("marks the root when reduced motion is preferred", async () => {
    stubReducedMotion(true);
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    expect(readerRoot(container)).toHaveAttribute("data-reduced-motion", "true");
  });

  it("omits data-reduced-motion when motion is allowed", async () => {
    stubReducedMotion(false);
    const { container } = render(<Reader source={makeSource()} storage={null} />);
    await screen.findByAltText("page-1.jpg");

    expect(readerRoot(container)).not.toHaveAttribute("data-reduced-motion");
  });

  it("makes strip progress jumps instant when reduced motion is preferred", async () => {
    stubReducedMotion(true);
    const { container } = render(
      <Reader source={makeSource()} storage={null} settings={{ mode: "strip" }} />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    const target = container.querySelector<HTMLElement>('.kx-strip-page[data-page="3"]');
    if (target === null) throw new Error("target strip page not rendered");
    const scrollIntoView = vi.fn();
    target.scrollIntoView = scrollIntoView;

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });

  it("announces an active page failure once and keeps it stable across rerenders", async () => {
    const source = makeSource({
      fetchPage: vi.fn<NonNullable<ReaderSource["fetchPage"]>>(async () => {
        throw new Error("gone");
      }),
    });
    const { container, rerender } = render(
      <Reader source={source} storage={null} settings={{ mode: "single" }} />,
    );

    await waitFor(() => expect(announcer(container).textContent).toContain("Page 1 couldn't load"));
    // Offscreen mounted pages fail too, but only the active page is announced.
    expect(announcer(container).textContent).toBe("Page 1 couldn't load");

    await waitFor(() =>
      expect(container.querySelector('.kx-page[data-page="3"] .kx-page__error')).not.toBeNull(),
    );
    rerender(<Reader source={source} storage={null} settings={{ mode: "single" }} />);
    // An unchanged rerender and a persistent error do not append a new nonce.
    expect(announcer(container).textContent).toBe("Page 1 couldn't load");
  });

  it("keeps off-screen page failures silent", async () => {
    const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(async (url: string) => {
      if (url.includes("page-2.jpg")) throw new Error("gone");
      return new Blob(["page"], { type: "image/jpeg" });
    });
    const { container } = render(
      <Reader source={makeSource({ fetchPage })} storage={null} settings={{ mode: "single" }} />,
    );
    await screen.findByAltText("page-1.jpg");

    // Page 2 is mounted in the prefetch window but outside the active spread.
    await waitFor(() =>
      expect(container.querySelector('.kx-page[data-page="2"] .kx-page__error')).not.toBeNull(),
    );
    expect(announcer(container).textContent).not.toContain("Page 2");
  });

  it("announces a previously failed page when it becomes active", async () => {
    const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(async (url: string) => {
      if (url.includes("page-3.jpg")) throw new Error("gone");
      return new Blob(["page"], { type: "image/jpeg" });
    });
    const { container } = render(
      <Reader source={makeSource({ fetchPage })} storage={null} settings={{ mode: "single" }} />,
    );
    await screen.findByAltText("page-1.jpg");
    await waitFor(() =>
      expect(container.querySelector('.kx-page[data-page="3"] .kx-page__error')).not.toBeNull(),
    );
    expect(announcer(container).textContent).not.toContain("Page 3");

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    await waitFor(() => expect(announcer(container).textContent).toContain("Page 3 couldn't load"));
  });

  it("announces the first page when the chapter changes", async () => {
    const source = makeSource();
    const { container, rerender } = render(
      <Reader source={source} storage={null} chapterId="c1" settings={{ mode: "single" }} />,
    );
    await screen.findByAltText("page-1.jpg");
    expect(announcer(container).textContent).toBe("");

    rerender(
      <Reader source={source} storage={null} chapterId="c2" settings={{ mode: "single" }} />,
    );

    await waitFor(() => expect(source.loadChapter).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(announcer(container).textContent).toContain("Page 1 of 4"));
  });

  it("forwards shortcut label overrides from Reader", async () => {
    render(
      <Reader
        source={makeSource()}
        storage={null}
        labels={{
          shortcuts: {
            headings: { context: "Contexte" },
            rows: { "open-settings": { action: "Réglages" } },
          },
        }}
      />,
    );
    await screen.findByAltText("page-1.jpg");

    fireEvent.keyDown(window, { key: "?" });
    const dialog = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(dialog).getByRole("columnheader", { name: "Contexte" })).toBeInTheDocument();
    expect(within(dialog).getByText("Réglages")).toBeInTheDocument();
    expect(within(dialog).getByRole("columnheader", { name: "Action" })).toBeInTheDocument();
  });

  it("does not create per-page live regions or alerts inside the reader", async () => {
    const source = makeSource({
      fetchPage: vi.fn<NonNullable<ReaderSource["fetchPage"]>>(async () => {
        throw new Error("gone");
      }),
    });
    const { container } = render(
      <Reader source={source} storage={null} settings={{ mode: "single" }} />,
    );

    await waitFor(() => {
      expect(container.querySelector('.kx-page[data-page="1"] .kx-page__error')).not.toBeNull();
      expect(announcer(container).textContent).toContain("Page 1 couldn't load");
    });
    expect(container.querySelectorAll(".kx-page [aria-live]").length).toBe(0);
    expect(container.querySelectorAll('.kx-page [role="alert"]').length).toBe(0);
    // The reader-wide announcer still reports the active failure.
    expect(announcer(container).textContent).toContain("Page 1 couldn't load");
  });

  it("joins simultaneous failures into one announcement", async () => {
    vi.useFakeTimers();
    try {
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(
        () => new Promise<Blob>(() => {}),
      );
      const { container } = render(
        <Reader
          source={makeSource({ fetchPage })}
          storage={null}
          settings={{ mode: "double" }}
          watchdogMs={50}
        />,
      );
      await flushPromises();
      expect(announcer(container).textContent).not.toContain("taking too long");

      await advance(1000);

      // Both pages in the active spread stall in the same watchdog tick.
      expect(announcer(container).textContent).toBe(
        "Page 1 is taking too long Page 2 is taking too long",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("announces a page entering the stalled state", async () => {
    vi.useFakeTimers();
    try {
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(
        () => new Promise<Blob>(() => {}),
      );
      const source = makeSource({ fetchPage });
      const { container } = render(
        <Reader source={source} storage={null} settings={{ mode: "single" }} watchdogMs={50} />,
      );
      await flushPromises();

      expect(announcer(container).textContent).not.toContain("taking too long");

      await advance(1000);

      expect(announcer(container).textContent).toContain("Page 1 is taking too long");
    } finally {
      vi.useRealTimers();
    }
  });
});

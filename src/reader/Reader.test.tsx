// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSettingsFor, SETTINGS_KEY } from "../settings/defaults";
import { createMemoryStorage, saveSettings } from "../settings/storage";
import type { ChapterRef, ReaderChapter, ReaderSource } from "../types";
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

function tap(element: HTMLElement, clientX: number, pointerId = 1): void {
  fireEvent.pointerDown(element, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.pointerUp(element, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.click(element, { clientX, detail: 1 });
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

interface FakeEntryInit {
  target: Element;
  isIntersecting: boolean;
}

class TestIntersectionObserver implements IntersectionObserver {
  static instances: TestIntersectionObserver[] = [];

  readonly root: Element | Document | null;
  readonly rootMargin: string;
  readonly scrollMargin: string;
  readonly thresholds: readonly number[];
  readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback;
    this.root = options.root ?? null;
    this.rootMargin = options.rootMargin ?? "0px";
    this.scrollMargin = options.scrollMargin ?? "0px";
    this.thresholds = Array.isArray(options.threshold)
      ? options.threshold
      : [options.threshold ?? 0];
    TestIntersectionObserver.instances.push(this);
  }

  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  emit(entries: FakeEntryInit[]): void {
    this.callback(
      entries.map(({ target, isIntersecting }) => {
        const rect = target.getBoundingClientRect();
        return {
          target,
          isIntersecting,
          intersectionRatio: isIntersecting ? 1 : 0,
          boundingClientRect: rect,
          intersectionRect: rect,
          rootBounds: null,
          time: 0,
        } as IntersectionObserverEntry;
      }),
      this,
    );
  }
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Reader", () => {
  it("loads a chapter on mount and renders the first spread", async () => {
    const source = makeSource();
    const { container } = render(<Reader source={source} storage={null} />);

    expect(await screen.findByAltText("page-1.jpg")).toBeInTheDocument();
    expect(screen.getByAltText("page-2.jpg")).toBeInTheDocument();
    expect(source.loadChapter).toHaveBeenCalledTimes(1);

    const root = readerRoot(container);
    expect(root).toHaveAttribute("role", "region");
    expect(root).toHaveAttribute("aria-label", "Comic reader");
    expect(root).toHaveAttribute("data-theme", "dark");
    expect(root).toHaveAttribute("data-mode", "double");
    expect(root).toHaveAttribute("data-direction", "ltr");
    expect(root).toHaveAttribute("data-chrome", "visible");
    expect(root).toHaveAttribute("data-progress", "left");
  });

  it("does not reload the chapter when an inline source identity changes", async () => {
    const source = makeSource();
    const { rerender } = render(<Reader source={source} storage={null} />);

    await screen.findByAltText("page-1.jpg");
    expect(source.loadChapter).toHaveBeenCalledTimes(1);

    rerender(<Reader source={{ ...source }} storage={null} />);

    expect(source.loadChapter).toHaveBeenCalledTimes(1);
    expect(screen.getByAltText("page-1.jpg")).toBeInTheDocument();
  });

  it("marks a hanging mounted page stalled after the watchdog", async () => {
    vi.useFakeTimers();
    try {
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(
        () => new Promise<Blob>(() => {}),
      );
      const source = makeSource({ fetchPage });

      render(<Reader source={source} storage={null} watchdogMs={50} />);
      await flushPromises();

      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();

      await advance(1000);

      expect(screen.getByText("Page 1 is taking too long")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("recovers a stalled page when its blob resolves after the watchdog", async () => {
    vi.useFakeTimers();
    try {
      const pending: Array<(blob: Blob) => void> = [];
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(
        () =>
          new Promise<Blob>((resolve) => {
            pending.push(resolve);
          }),
      );
      const source = makeSource({ fetchPage });

      render(<Reader source={source} storage={null} watchdogMs={50} />);
      await flushPromises();
      await advance(1000);

      expect(screen.getByText("Page 1 is taking too long")).toBeInTheDocument();
      expect(screen.queryByAltText("page-1.jpg")).not.toBeInTheDocument();

      await act(async () => {
        for (const resolve of pending) {
          resolve(new Blob(["page"], { type: "image/jpeg" }));
        }
        for (let index = 0; index < 10; index += 1) await Promise.resolve();
      });

      const img = screen.getByAltText("page-1.jpg");
      expect(img).toBeInTheDocument();

      fireEvent.load(img);

      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("stalls an offline page failure and surfaces the connection message", async () => {
    const onlineSpy = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      const onError = vi.fn();
      const fetchPage = vi.fn<NonNullable<ReaderSource["fetchPage"]>>(async () => {
        throw new Error("network down");
      });
      const source = makeSource({ fetchPage });

      render(<Reader source={source} storage={null} onError={onError} />);

      expect(await screen.findByText("Page 1 is taking too long")).toBeInTheDocument();
      expect(screen.queryByText("Page 1 couldn't load")).not.toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: "Retry" }).length).toBeGreaterThan(0);
      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "page",
          page: 0,
          message: expect.stringContaining("Retry connection"),
        }),
      );
    } finally {
      onlineSpy.mockRestore();
    }
  });

  it("reports a chapter load failure and renders a retry button", async () => {
    const onError = vi.fn();
    const loadChapter = vi.fn<ReaderSource["loadChapter"]>(async () => {
      throw new Error("boom");
    });
    const source = makeSource({ loadChapter });

    render(<Reader source={source} storage={null} onError={onError} />);

    expect(await screen.findByText("boom")).toBeInTheDocument();
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "chapter", message: "boom" }),
    );

    const retry = screen.getByRole("button", { name: "Retry" });
    await userEvent.click(retry);
    await waitFor(() => expect(loadChapter).toHaveBeenCalledTimes(2));
  });

  it("polls a placeholder chapter and jumps to page zero when it becomes ready", async () => {
    vi.useFakeTimers();
    try {
      const placeholder = makeChapter({
        ready: false,
        transfer: { state: "downloading", progress: 0.4 },
      });
      const ready = makeChapter({ ready: true });
      const refreshChapter = vi.fn<NonNullable<ReaderSource["refreshChapter"]>>();
      refreshChapter
        .mockResolvedValueOnce({
          ...placeholder,
          transfer: { state: "downloading", progress: 0.6 },
        })
        .mockResolvedValueOnce(ready);
      const source = makeSource({
        loadChapter: vi.fn(async () => placeholder),
        refreshChapter,
      });
      const onPageChange = vi.fn();

      const { container } = render(
        <Reader
          source={source}
          storage={null}
          initialPage={2}
          pollIntervalMs={1000}
          onPageChange={onPageChange}
        />,
      );

      await flushPromises();

      expect(screen.getByText("Transfer in progress")).toBeInTheDocument();
      expect(screen.getByText("40%")).toBeInTheDocument();
      expect(onPageChange).not.toHaveBeenCalled();

      await advance(1000);

      expect(refreshChapter).toHaveBeenCalledTimes(1);
      expect(screen.getByText("60%")).toBeInTheDocument();
      expect(onPageChange).not.toHaveBeenCalled();

      await advance(1000);

      expect(refreshChapter).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("Transfer in progress")).not.toBeInTheDocument();
      expect(screen.getByAltText("page-1.jpg")).toBeInTheDocument();
      expect(onPageChange).toHaveBeenCalledWith(0, expect.objectContaining({ id: "c1" }));

      const activeSpread = container.querySelector<HTMLElement>(
        '[data-spread][data-active="true"]',
      );
      expect(activeSpread).toHaveAttribute("data-spread", "0");

      await advance(5000);
      expect(refreshChapter).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps placeholder pages out of the watchdog until the chapter is ready", async () => {
    vi.useFakeTimers();
    try {
      const placeholder = makeChapter({
        ready: false,
        transfer: { state: "downloading", progress: 0.3 },
      });
      const ready = makeChapter({ ready: true });
      const refreshChapter = vi
        .fn<NonNullable<ReaderSource["refreshChapter"]>>()
        .mockResolvedValueOnce(placeholder)
        .mockResolvedValueOnce(placeholder)
        .mockResolvedValueOnce(ready);
      const source = makeSource({
        loadChapter: vi.fn(async () => placeholder),
        refreshChapter,
      });

      render(<Reader source={source} storage={null} watchdogMs={50} pollIntervalMs={1000} />);
      await flushPromises();

      expect(screen.getByText("Transfer in progress")).toBeInTheDocument();

      await advance(1000);
      await advance(1000);

      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();

      await advance(1000);
      await flushPromises();

      expect(screen.getByAltText("page-1.jpg")).toBeInTheDocument();
      expect(screen.queryByText("Page 1 is taking too long")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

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

    const stage = container.querySelector<HTMLElement>(".kx-paged");
    if (stage === null) throw new Error("paged stage not rendered");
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
  });

  it("emits onPageChange with the reading page when turning pages", async () => {
    const onPageChange = vi.fn();
    const source = makeSource();
    const { container } = render(
      <Reader source={source} storage={null} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-1.jpg");
    expect(onPageChange).not.toHaveBeenCalled();

    const stage = container.querySelector<HTMLElement>(".kx-paged");
    if (stage === null) throw new Error("paged stage not rendered");
    mockRect(stage, 900, 600);

    fireEvent.click(stage, { clientX: 810, detail: 1 });

    expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");
  });

  it("starts auto page turning with P and stops with a second P", async () => {
    vi.useFakeTimers();
    try {
      const base = defaultSettingsFor("desktop");
      const { container } = render(
        <Reader
          source={makeSource()}
          storage={null}
          settings={{
            ...base,
            mode: "single",
            autoScroll: { ...base.autoScroll, pageTurnInterval: 5 },
          }}
        />,
      );

      await flushPromises();
      expect(activeSpread(container)).toBe("0");

      fireEvent.keyDown(window, { key: "p" });

      await advance(4999);
      expect(activeSpread(container)).toBe("0");

      await advance(1);
      expect(activeSpread(container)).toBe("1");

      fireEvent.keyDown(window, { key: "p" });
      await advance(5000);
      expect(activeSpread(container)).toBe("1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops auto page turning at the final spread", async () => {
    await import("../controls/ToolbarRail");
    vi.useFakeTimers();
    try {
      const base = defaultSettingsFor("desktop");
      const { container } = render(
        <Reader
          source={makeSource()}
          storage={null}
          initialPage={3}
          settings={{
            ...base,
            mode: "single",
            autoScroll: { ...base.autoScroll, pageTurnInterval: 1 },
          }}
        />,
      );

      await flushPromises();
      expect(activeSpread(container)).toBe("3");

      fireEvent.keyDown(window, { key: "p" });
      await advance(1000);
      expect(activeSpread(container)).toBe("3");

      // The hook stopped itself, so the rail offers Play rather than Pause.
      fireEvent.keyDown(window, { key: "s" });
      await flushPromises();
      expect(screen.getByRole("button", { name: "Play" })).toHaveAttribute("aria-pressed", "false");
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops auto page turning from the rail play control", async () => {
    await import("../controls/ToolbarRail");
    vi.useFakeTimers();
    try {
      const base = defaultSettingsFor("desktop");
      const { container } = render(
        <Reader
          source={makeSource()}
          storage={null}
          settings={{
            ...base,
            mode: "single",
            autoScroll: { ...base.autoScroll, pageTurnInterval: 10 },
          }}
        />,
      );

      await flushPromises();
      fireEvent.keyDown(window, { key: "p" });
      fireEvent.keyDown(window, { key: "s" });
      await flushPromises();

      const pause = screen.getByRole("button", { name: "Pause" });
      expect(pause).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(pause);

      expect(screen.getByRole("button", { name: "Play" })).toHaveAttribute("aria-pressed", "false");
      await advance(10_000);
      expect(activeSpread(container)).toBe("0");
    } finally {
      vi.useRealTimers();
    }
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

  it("applies controlled settings over defaults and does not write storage", async () => {
    const storage = createMemoryStorage();
    const setItem = vi.spyOn(storage, "setItem");
    const source = makeSource();
    const { container } = render(
      <Reader
        source={source}
        storage={storage}
        settings={{ mode: "single", direction: "rtl" }}
        theme="light"
      />,
    );

    await screen.findByAltText("page-1.jpg");

    const root = readerRoot(container);
    expect(root).toHaveAttribute("data-mode", "single");
    expect(root).toHaveAttribute("data-direction", "rtl");
    expect(root).toHaveAttribute("data-theme", "light");
    expect(setItem).not.toHaveBeenCalled();

    expect(container.querySelectorAll('[data-spread="0"] .kx-page')).toHaveLength(1);
  });

  it("uses stored settings when settings are not controlled", async () => {
    const storage = createMemoryStorage();
    saveSettings(storage, SETTINGS_KEY, {
      ...defaultSettingsFor("desktop"),
      mode: "single",
      direction: "rtl",
    });
    const source = makeSource();
    const { container } = render(<Reader source={source} storage={storage} />);

    const root = readerRoot(container);
    await waitFor(() => expect(root).toHaveAttribute("data-mode", "single"));
    expect(root).toHaveAttribute("data-direction", "rtl");
  });

  it("layers defaultSettings over device defaults before stored values", async () => {
    const storage = createMemoryStorage();
    // A partial stored object: missing fields must still come from defaultSettings.
    storage.setItem(SETTINGS_KEY, JSON.stringify({ gap: 8 }));
    const source = makeSource();
    const { container } = render(
      <Reader source={source} storage={storage} defaultSettings={{ gap: 20, direction: "rtl" }} />,
    );

    const root = readerRoot(container);
    await waitFor(() => expect(root).toHaveAttribute("data-direction", "rtl"));
    expect(root.style.getPropertyValue("--kx-gap")).toBe("8px");
  });

  it("opens the settings panel from the rail and persists a mode change", async () => {
    const storage = createMemoryStorage();
    const source = makeSource();
    const { container } = render(<Reader source={source} storage={storage} />);

    await screen.findByAltText("page-1.jpg");
    const root = readerRoot(container);

    fireEvent.click(await screen.findByRole("button", { name: "Settings" }));

    expect(root).toHaveAttribute("data-panel", "settings");
    expect(screen.getByRole("heading", { name: "Layout" })).toBeInTheDocument();
    expect(screen.getByLabelText("Reading mode")).toHaveValue("double");

    fireEvent.change(screen.getByLabelText("Reading mode"), { target: { value: "single" } });

    expect(root).toHaveAttribute("data-mode", "single");
    await waitFor(() => {
      const stored = storage.getItem(SETTINGS_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored ?? "{}")).toMatchObject({ mode: "single" });
    });
  });

  it("passes host messages into the settings panel", async () => {
    const source = makeSource();
    render(
      <Reader
        source={source}
        storage={null}
        messages={{ settings: "Réglages", close: "Fermer" }}
      />,
    );

    await screen.findByAltText("page-1.jpg");

    fireEvent.click(await screen.findByRole("button", { name: "Réglages" }));

    expect(screen.getByRole("dialog", { name: "Réglages" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Réglages" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });

  it("passes host settings labels into the settings panel", async () => {
    render(
      <Reader
        source={makeSource()}
        storage={null}
        labels={{
          settings: {
            groups: { Layout: "Disposition" },
            fields: { mode: "Mode de lecture" },
          },
        }}
      />,
    );

    await screen.findByAltText("page-1.jpg");
    fireEvent.keyDown(window, { key: "s" });

    expect(await screen.findByRole("heading", { name: "Disposition" })).toBeInTheDocument();
    expect(screen.getByLabelText("Mode de lecture")).toHaveValue("double");
    expect(screen.queryByRole("heading", { name: "Layout" })).not.toBeInTheDocument();
  });

  it("aborts the chapter request on unmount", () => {
    let signal: AbortSignal | undefined;
    const loadChapter = vi.fn<ReaderSource["loadChapter"]>(({ signal: nextSignal }) => {
      signal = nextSignal;
      return new Promise<ReaderChapter>(() => {});
    });
    const source = makeSource({ loadChapter });

    const { unmount } = render(<Reader source={source} storage={null} />);
    expect(signal).toBeDefined();

    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("renders the empty-chapter message or host empty slot when a chapter has no pages", async () => {
    const messageSource = makeSource({
      loadChapter: vi.fn(async () => makeChapter({ pages: [] })),
    });
    const messageRender = render(<Reader source={messageSource} storage={null} />);
    expect(await screen.findByText("This chapter has no pages")).toBeInTheDocument();
    messageRender.unmount();

    const slotSource = makeSource({
      loadChapter: vi.fn(async () => makeChapter({ pages: [] })),
    });
    render(<Reader source={slotSource} storage={null} slots={{ empty: <p>Nothing here</p> }} />);

    expect(await screen.findByText("Nothing here")).toBeInTheDocument();
    expect(screen.queryByText("This chapter has no pages")).not.toBeInTheDocument();
  });

  it("renders the long strip instead of paged spreads in strip mode", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
    const source = makeSource();
    const { container } = render(
      <Reader source={source} storage={null} settings={{ mode: "strip" }} />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());

    expect(container.querySelector(".kx-paged")).toBeNull();
    expect(container.querySelector("[data-spread]")).toBeNull();
    expect(readerRoot(container)).toHaveAttribute("data-mode", "strip");
    expect(container.querySelectorAll(".kx-strip-page")).toHaveLength(4);
  });

  it("toggles the chrome on a double middle tap in strip mode", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
    const { container } = render(
      <Reader source={makeSource()} storage={null} settings={{ mode: "strip" }} />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    mockRect(strip, 900, 600);

    tap(strip, 450, 1);
    tap(strip, 450, 2);

    expect(readerRoot(container)).toHaveAttribute("data-chrome", "hidden");
  });

  it("does not turn pages from strip edge taps", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader
        source={makeSource()}
        storage={null}
        settings={{ mode: "strip" }}
        onPageChange={onPageChange}
      />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    const strip = container.querySelector<HTMLElement>(".kx-strip");
    if (strip === null) throw new Error("strip not rendered");
    mockRect(strip, 900, 600);

    fireEvent.click(strip, { clientX: 810, detail: 1 });

    expect(onPageChange).not.toHaveBeenCalled();
  });

  it("positions the strip at initialPage on mount", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
    const scrolled: Array<{
      element: Element;
      behavior: ScrollBehavior | undefined;
      scrollBehavior: string;
    }> = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = vi.fn(function (
      this: Element,
      arg?: boolean | ScrollIntoViewOptions,
    ) {
      scrolled.push({
        element: this,
        behavior: typeof arg === "object" ? arg.behavior : undefined,
        scrollBehavior:
          (this.closest(".kx-strip") as HTMLElement | null)?.style.scrollBehavior ?? "",
      });
    });

    try {
      const { container } = render(
        <Reader
          source={makeSource()}
          storage={null}
          initialPage={2}
          settings={{ mode: "strip" }}
        />,
      );

      await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
      await waitFor(() => expect(scrolled).toHaveLength(1));
      expect(scrolled[0]?.element.getAttribute("data-page")).toBe("3");
      // The strip CSS smooths scrolling, but positioning must still snap.
      expect(scrolled[0]?.behavior).toBe("instant");
      expect(scrolled[0]?.scrollBehavior).toBe("auto");

      // An observer reporting the same page must not trigger another scroll.
      const viewport = TestIntersectionObserver.instances.find(
        (observer) => observer.rootMargin === "0px",
      );
      const target = container.querySelector('.kx-strip-page[data-page="3"]');
      if (viewport === undefined || target === null) throw new Error("strip observer missing");
      act(() => {
        viewport.emit([{ target, isIntersecting: true }]);
      });
      expect(scrolled).toHaveLength(1);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("jumps to the top without a smooth scroll when the chapter changes", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
    const source = makeSource();
    const scrolled: Array<{
      page: string | null;
      behavior: ScrollBehavior | undefined;
      scrollBehavior: string;
    }> = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = vi.fn(function (
      this: Element,
      arg?: boolean | ScrollIntoViewOptions,
    ) {
      scrolled.push({
        page: this.getAttribute("data-page"),
        behavior: typeof arg === "object" ? arg.behavior : undefined,
        scrollBehavior:
          (this.closest(".kx-strip") as HTMLElement | null)?.style.scrollBehavior ?? "",
      });
    });

    try {
      const { container, rerender } = render(
        <Reader
          source={source}
          storage={null}
          chapterId="c1"
          settings={{ mode: "strip", scrollStyle: "smooth" }}
        />,
      );

      await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
      scrolled.length = 0;

      rerender(
        <Reader
          source={source}
          storage={null}
          chapterId="c2"
          settings={{ mode: "strip", scrollStyle: "smooth" }}
        />,
      );

      await waitFor(() => expect(scrolled.length).toBeGreaterThan(0));
      expect(scrolled[0]).toMatchObject({
        page: "1",
        behavior: "instant",
        scrollBehavior: "auto",
      });
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("keeps the current image centered when the strip width changes", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
    const source = makeSource();
    const view = (width: number) => (
      <Reader
        source={source}
        storage={null}
        page={2}
        settings={{ mode: "strip", stripWidth: width }}
      />
    );
    const { container, rerender } = render(view(70));

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());
    await act(async () => {});

    const strip = container.querySelector<HTMLElement>(".kx-strip");
    const pages = Array.from(container.querySelectorAll<HTMLElement>(".kx-strip-page"));
    if (strip === null || pages.length < 3) throw new Error("strip pages not rendered");

    pages.forEach((element, index) => {
      Object.defineProperty(element, "offsetTop", { configurable: true, value: index * 500 });
      Object.defineProperty(element, "offsetHeight", { configurable: true, value: 500 });
    });
    Object.defineProperty(strip, "clientHeight", { configurable: true, value: 600 });
    Object.defineProperty(strip, "scrollHeight", { configurable: true, value: 3000 });
    // The viewport center (1000 + 600 / 2) sits inside the third page.
    Object.defineProperty(strip, "scrollTop", { configurable: true, writable: true, value: 1000 });
    const scrollTo = vi.fn();
    strip.scrollTo = scrollTo;

    // Let the scroll sampler record the centered page before resizing.
    strip.dispatchEvent(new Event("scroll"));
    await act(async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });

    rerender(view(80));

    // Center page 3 (offsetTop 1000, height 500) in a 600px viewport.
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 950, behavior: "instant" }));
  });

  it("jumps the strip to the target page instantly from the progress bar", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
    const onPageChange = vi.fn();
    const { container } = render(
      <Reader
        source={makeSource()}
        storage={null}
        settings={{ mode: "strip" }}
        onPageChange={onPageChange}
      />,
    );

    await waitFor(() => expect(container.querySelector(".kx-strip")).not.toBeNull());

    const target = container.querySelector<HTMLElement>('.kx-strip-page[data-page="3"]');
    if (target === null) throw new Error("target strip page not rendered");
    const scrollIntoView = vi.fn();
    target.scrollIntoView = scrollIntoView;

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "instant", block: "start" });
    expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });

  it("jumps to a spread from the progress bar and emits once", async () => {
    const onPageChange = vi.fn();
    const source = makeSource();
    const { container } = render(
      <Reader source={source} storage={null} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-1.jpg");
    expect(container.querySelector('[data-spread="0"]')).toHaveAttribute("data-active", "true");

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");
    expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });

  it("emits a controlled progress jump once without waiting for the page prop", async () => {
    const onPageChange = vi.fn();
    const source = makeSource();
    const { container, rerender } = render(
      <Reader source={source} storage={null} page={0} onPageChange={onPageChange} />,
    );

    await screen.findByAltText("page-1.jpg");

    fireEvent.click(screen.getByRole("button", { name: "Jump to page 3" }));

    expect(onPageChange).toHaveBeenCalledWith(2, expect.objectContaining({ id: "c1" }));
    expect(onPageChange).toHaveBeenCalledTimes(1);

    rerender(<Reader source={source} storage={null} page={2} onPageChange={onPageChange} />);

    expect(container.querySelector('[data-spread="1"]')).toHaveAttribute("data-active", "true");
    expect(onPageChange).toHaveBeenCalledTimes(1);
  });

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
    expect(within(card).getByRole("button", { name: "Previous chapter" })).toBeEnabled();
    expect(within(card).getByRole("button", { name: "Next chapter" })).toBeEnabled();

    fireEvent.click(within(card).getByRole("button", { name: "Next chapter" }));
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

  it("updates the page when the strip reports a new topmost page", async () => {
    TestIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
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

    const load = TestIntersectionObserver.instances.find(
      (observer) => observer.rootMargin === "2500px 0px",
    );
    const viewport = TestIntersectionObserver.instances.find(
      (observer) => observer.rootMargin === "0px",
    );
    if (load === undefined || viewport === undefined) {
      throw new Error("strip observers not created");
    }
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

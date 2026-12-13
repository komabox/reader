// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent } from "@testing-library/react";
import { act } from "react";
import { vi } from "vitest";
import type { ReaderChapter, ReaderSource } from "../types";

export function makeChapter(overrides: Partial<ReaderChapter> = {}): ReaderChapter {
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

export function makeSource(overrides: Partial<ReaderSource> = {}): ReaderSource {
  return {
    loadChapter: vi.fn<ReaderSource["loadChapter"]>(async ({ chapterId }) =>
      makeChapter(chapterId === undefined ? {} : { id: chapterId }),
    ),
    resolvePageUrl: (page) => `/pages/${page.name}`,
    fetchPage: async () => new Blob(["page"], { type: "image/jpeg" }),
    ...overrides,
  };
}

export function readerRoot(container: HTMLElement): HTMLElement {
  const root = container.querySelector<HTMLElement>(".kx-reader");
  if (root === null) throw new Error("reader root not rendered");
  return root;
}

export function getStage(container: HTMLElement): HTMLElement {
  const stage = container.querySelector<HTMLElement>(".kx-paged");
  if (stage === null) throw new Error("paged stage not rendered");
  return stage;
}

export function activeSpread(container: HTMLElement): string | null {
  return (
    container.querySelector<HTMLElement>('[data-spread][data-active="true"]')?.dataset.spread ??
    null
  );
}

export function mockRect(element: Element, width: number, height: number): void {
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
  });
}

export function tap(element: HTMLElement, clientX: number, pointerId = 1): void {
  fireEvent.pointerDown(element, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.pointerUp(element, { pointerId, clientX, clientY: 100, button: 0 });
  fireEvent.click(element, { clientX, detail: 1 });
}

export function swipe(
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

/** Flush pending promise chains while fake timers are installed. */
export async function flushPromises(): Promise<void> {
  await act(async () => {
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
  });
}

export async function advance(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
  });
}

export interface FakeEntryInit {
  target: Element;
  isIntersecting: boolean;
}

export class TestIntersectionObserver implements IntersectionObserver {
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
          rootBounds: null as DOMRectReadOnly | null,
          time: 0,
        };
      }),
      this,
    );
  }
}

export function useTestIntersectionObserver(): void {
  TestIntersectionObserver.instances = [];
  vi.stubGlobal("IntersectionObserver", TestIntersectionObserver);
}

export function findObserver(rootMargin: string): TestIntersectionObserver {
  const observer = TestIntersectionObserver.instances.find(
    (candidate) => candidate.rootMargin === rootMargin,
  );
  if (observer === undefined) throw new Error(`no observer with rootMargin ${rootMargin}`);
  return observer;
}

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { act, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { AutoScrollSettings, ReaderSettings } from "../settings/types";
import { useAutoAdvance } from "./useAutoAdvance";

interface HarnessProps {
  settings: ReaderSettings;
  enabled?: boolean;
  // biome-ignore lint/suspicious/noConfusingVoidType: an omitted return value means "continue".
  onPageTurn?: () => boolean | void;
  onReachEnd?: () => void;
  onStep?: (amount: number) => void;
}

function Harness({ settings, enabled, onPageTurn, onReachEnd, onStep }: HarnessProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const auto = useAutoAdvance({
    settings,
    scrollRef,
    enabled,
    onPageTurn: onPageTurn ?? (() => true),
    onReachEnd,
    onStep,
  });

  return (
    <div>
      <div data-testid="strip" ref={scrollRef} />
      <button type="button" onClick={auto.toggle}>
        toggle
      </button>
      <button type="button" onClick={auto.stop}>
        stop
      </button>
      <span data-testid="playing">{auto.playing ? "playing" : "stopped"}</span>
    </div>
  );
}

function makeSettings(
  mode: ReaderSettings["mode"],
  auto: Partial<AutoScrollSettings> = {},
): ReaderSettings {
  const base = defaultSettingsFor("desktop");
  return { ...base, mode, autoScroll: { ...base.autoScroll, ...auto } };
}

interface StripMetrics {
  scrollHeight?: number;
  clientHeight?: number;
  scrollTop?: number;
}

function setupStrip({ scrollHeight = 1000, clientHeight = 100, scrollTop = 0 }: StripMetrics = {}) {
  const strip = screen.getByTestId("strip");
  Object.defineProperty(strip, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(strip, "clientHeight", { configurable: true, value: clientHeight });
  strip.scrollTop = scrollTop;
  return strip;
}

let frameCallbacks = new Map<number, FrameRequestCallback>();
let nextFrameId = 1;
let hidden = false;

function runFrame(timestamp: number): void {
  const pending = [...frameCallbacks.values()];
  frameCallbacks.clear();
  act(() => {
    for (const callback of pending) callback(timestamp);
  });
}

function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function setHidden(next: boolean): void {
  hidden = next;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

beforeEach(() => {
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  frameCallbacks = new Map();
  nextFrameId = 1;
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn((callback: FrameRequestCallback) => {
      const id = nextFrameId;
      nextFrameId += 1;
      frameCallbacks.set(id, callback);
      return id;
    }),
  );
  vi.stubGlobal(
    "cancelAnimationFrame",
    vi.fn((id: number) => {
      frameCallbacks.delete(id);
    }),
  );
});

afterEach(() => {
  Reflect.deleteProperty(document, "hidden");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useAutoAdvance continuous strip", () => {
  it("advances scrollTop with requestAnimationFrame and stops at the bottom", () => {
    const onReachEnd = vi.fn();
    render(
      <Harness
        settings={makeSettings("strip", { style: "continuous", speed: 100 })}
        onReachEnd={onReachEnd}
      />,
    );
    const strip = setupStrip({ scrollHeight: 400, clientHeight: 100 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(screen.getByTestId("playing")).toHaveTextContent("playing");

    runFrame(0);
    expect(strip.scrollTop).toBe(0);

    runFrame(1000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    runFrame(2000);
    expect(strip.scrollTop).toBeCloseTo(200, 5);
    expect(onReachEnd).not.toHaveBeenCalled();

    runFrame(3000);
    expect(strip.scrollTop).toBeCloseTo(300, 5);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");
  });

  it("pauses while the document is hidden and resumes without a burst", () => {
    render(<Harness settings={makeSettings("strip", { style: "continuous", speed: 100 })} />);
    const strip = setupStrip({ scrollHeight: 5000, clientHeight: 100 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    runFrame(0);
    runFrame(1000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    setHidden(true);
    runFrame(2000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    setHidden(false);
    runFrame(3000);
    // The resume frame re-seeds the timestamp instead of applying the hidden gap.
    expect(strip.scrollTop).toBeCloseTo(100, 5);

    runFrame(4000);
    expect(strip.scrollTop).toBeCloseTo(200, 5);
  });

  it("stops without reporting the end when there is nothing to scroll", () => {
    const onReachEnd = vi.fn();
    render(
      <Harness
        settings={makeSettings("strip", { style: "continuous", speed: 100 })}
        onReachEnd={onReachEnd}
      />,
    );
    setupStrip({ scrollHeight: 100, clientHeight: 100 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    runFrame(0);

    expect(onReachEnd).not.toHaveBeenCalled();
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");
  });
});

describe("useAutoAdvance step strip", () => {
  it("scrolls by a percentage of the viewport on every interval", () => {
    render(
      <Harness
        settings={makeSettings("strip", {
          style: "step",
          stepUnit: "scroll",
          scrollStepPercent: 50,
          interval: 1,
        })}
      />,
    );
    const strip = setupStrip({ scrollHeight: 1000, clientHeight: 100 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));

    advance(999);
    expect(strip.scrollTop).toBe(0);

    advance(1);
    expect(strip.scrollTop).toBeCloseTo(50, 5);

    advance(1000);
    expect(strip.scrollTop).toBeCloseTo(100, 5);
  });

  it("uses one viewport height for page steps", () => {
    const onStep = vi.fn();
    render(
      <Harness
        settings={makeSettings("strip", { style: "step", stepUnit: "page", interval: 1 })}
        onStep={onStep}
      />,
    );
    setupStrip({ scrollHeight: 1000, clientHeight: 240 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    advance(1000);

    expect(onStep).toHaveBeenCalledWith(240);
  });

  it("stops at the bottom and reports the end", () => {
    const onReachEnd = vi.fn();
    render(
      <Harness
        settings={makeSettings("strip", {
          style: "step",
          stepUnit: "scroll",
          scrollStepPercent: 50,
          interval: 1,
        })}
        onReachEnd={onReachEnd}
      />,
    );
    const strip = setupStrip({ scrollHeight: 120, clientHeight: 100, scrollTop: 0 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    advance(1000);

    expect(strip.scrollTop).toBeCloseTo(20, 5);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");
  });

  it("finishes at the intended end when onStep scrolls asynchronously", () => {
    const onReachEnd = vi.fn();
    const onStep = vi.fn();
    render(
      <Harness
        settings={makeSettings("strip", {
          style: "step",
          stepUnit: "scroll",
          scrollStepPercent: 50,
          interval: 1,
        })}
        onReachEnd={onReachEnd}
        onStep={onStep}
      />,
    );
    const strip = setupStrip({ scrollHeight: 160, clientHeight: 100 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));

    // `onStep` only starts a scroll; the smooth animation lands afterwards, so
    // scrollTop still reads the previous offset when the tick returns.
    advance(1000);
    expect(onStep).toHaveBeenCalledWith(50);
    expect(strip.scrollTop).toBe(0);
    strip.scrollTop = 50;
    expect(onReachEnd).not.toHaveBeenCalled();
    expect(screen.getByTestId("playing")).toHaveTextContent("playing");

    // The second step starts from 50 and heads for the 60px maximum, so the end
    // is reported now even though scrollTop only reaches 60 after the callback.
    advance(1000);
    expect(onStep).toHaveBeenCalledTimes(2);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");

    advance(1000);
    expect(onReachEnd).toHaveBeenCalledTimes(1);
  });

  it("stops without reporting the end when there is nothing to scroll", () => {
    const onReachEnd = vi.fn();
    const onStep = vi.fn();
    render(
      <Harness
        settings={makeSettings("strip", { style: "step", stepUnit: "page", interval: 1 })}
        onReachEnd={onReachEnd}
        onStep={onStep}
      />,
    );
    setupStrip({ scrollHeight: 100, clientHeight: 100 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    advance(1000);

    expect(onStep).not.toHaveBeenCalled();
    expect(onReachEnd).not.toHaveBeenCalled();
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");
  });

  it("skips step ticks while hidden and resumes when visible", () => {
    const onStep = vi.fn();
    render(
      <Harness
        settings={makeSettings("strip", { style: "step", stepUnit: "page", interval: 1 })}
        onStep={onStep}
      />,
    );
    setupStrip({ scrollHeight: 5000, clientHeight: 200 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    setHidden(true);
    advance(3000);
    expect(onStep).not.toHaveBeenCalled();

    setHidden(false);
    advance(1000);
    expect(onStep).toHaveBeenCalledTimes(1);
    expect(onStep).toHaveBeenCalledWith(200);
    expect(screen.getByTestId("playing")).toHaveTextContent("playing");
  });
});

describe("useAutoAdvance paged", () => {
  it("turns a page every page-turn interval and stops when it cannot continue", () => {
    // biome-ignore lint/suspicious/noConfusingVoidType: an omitted return value means "continue".
    const onPageTurn = vi.fn<() => boolean | void>();
    onPageTurn.mockReturnValueOnce(true).mockReturnValueOnce(false);
    render(
      <Harness
        settings={makeSettings("single", { pageTurnInterval: 2 })}
        onPageTurn={onPageTurn}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));

    advance(1999);
    expect(onPageTurn).not.toHaveBeenCalled();

    advance(1);
    expect(onPageTurn).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("playing")).toHaveTextContent("playing");

    advance(2000);
    expect(onPageTurn).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");
  });

  it("skips page turns while hidden and resumes when visible", () => {
    const onPageTurn = vi.fn(() => true);
    render(
      <Harness
        settings={makeSettings("single", { pageTurnInterval: 1 })}
        onPageTurn={onPageTurn}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    setHidden(true);
    advance(3000);
    expect(onPageTurn).not.toHaveBeenCalled();

    setHidden(false);
    advance(1000);
    expect(onPageTurn).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("playing")).toHaveTextContent("playing");
  });
});

describe("useAutoAdvance controls", () => {
  it("toggles and stops", () => {
    render(<Harness settings={makeSettings("single", { pageTurnInterval: 1 })} />);
    const toggle = screen.getByRole("button", { name: "toggle" });
    const stop = screen.getByRole("button", { name: "stop" });
    const status = screen.getByTestId("playing");

    fireEvent.click(toggle);
    expect(status).toHaveTextContent("playing");

    fireEvent.click(toggle);
    expect(status).toHaveTextContent("stopped");

    fireEvent.click(toggle);
    expect(status).toHaveTextContent("playing");

    fireEvent.click(stop);
    expect(status).toHaveTextContent("stopped");
  });

  it("does not run while disabled and stops when it becomes disabled", () => {
    const onPageTurn = vi.fn(() => true);
    const { rerender } = render(
      <Harness
        settings={makeSettings("single", { pageTurnInterval: 1 })}
        enabled={false}
        onPageTurn={onPageTurn}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    advance(1000);
    expect(onPageTurn).not.toHaveBeenCalled();
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");

    rerender(
      <Harness
        settings={makeSettings("single", { pageTurnInterval: 1 })}
        enabled
        onPageTurn={onPageTurn}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    advance(1000);
    expect(onPageTurn).toHaveBeenCalledTimes(1);

    rerender(
      <Harness
        settings={makeSettings("single", { pageTurnInterval: 1 })}
        enabled={false}
        onPageTurn={onPageTurn}
      />,
    );
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");
    advance(1000);
    expect(onPageTurn).toHaveBeenCalledTimes(1);
  });

  it("cancels pending frames when stopped", () => {
    render(<Harness settings={makeSettings("strip", { style: "continuous", speed: 100 })} />);
    setupStrip({ scrollHeight: 5000, clientHeight: 100 });

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    runFrame(0);
    fireEvent.click(screen.getByRole("button", { name: "stop" }));

    runFrame(1000);
    expect(screen.getByTestId("playing")).toHaveTextContent("stopped");
  });
});

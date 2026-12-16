// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import type { AutoScrollSettings, ReaderSettings } from "../settings/types";
import { useAutoAdvance } from "./useAutoAdvance";

interface HarnessProps {
  settings: ReaderSettings;
  enabled?: boolean;
  // An omitted return value means "continue".
  onPageTurn?: () => boolean | void;
}

function Harness({ settings, enabled, onPageTurn }: HarnessProps) {
  const auto = useAutoAdvance({
    settings,
    enabled,
    onPageTurn: onPageTurn ?? (() => true),
  });

  return (
    <div>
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

let hidden = false;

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
});

afterEach(() => {
  Reflect.deleteProperty(document, "hidden");
  vi.useRealTimers();
});

describe("useAutoAdvance paged", () => {
  it("turns a page every page-turn interval and stops when it cannot continue", () => {
    // An omitted return value means "continue".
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

  it("holds playing state without calling onPageTurn in strip mode", () => {
    const onPageTurn = vi.fn(() => true);
    render(
      <Harness settings={makeSettings("strip", { pageTurnInterval: 1 })} onPageTurn={onPageTurn} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    advance(3000);
    expect(screen.getByTestId("playing")).toHaveTextContent("playing");
    expect(onPageTurn).not.toHaveBeenCalled();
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
});

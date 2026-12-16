// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, render, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useViewportLock } from "./useViewportLock";
import type { ViewportLockController } from "./useViewportLock";

const originalFullscreenElement = Object.getOwnPropertyDescriptor(document, "fullscreenElement");
const originalExitFullscreen = Object.getOwnPropertyDescriptor(document, "exitFullscreen");
const originalOrientation = Object.getOwnPropertyDescriptor(screen, "orientation");

afterEach(() => {
  if (originalFullscreenElement === undefined) {
    Reflect.deleteProperty(document, "fullscreenElement");
  } else {
    Object.defineProperty(document, "fullscreenElement", originalFullscreenElement);
  }
  if (originalExitFullscreen === undefined) {
    Reflect.deleteProperty(document, "exitFullscreen");
  } else {
    Object.defineProperty(document, "exitFullscreen", originalExitFullscreen);
  }
  if (originalOrientation === undefined) {
    Reflect.deleteProperty(screen, "orientation");
  } else {
    Object.defineProperty(screen, "orientation", originalOrientation);
  }
  vi.restoreAllMocks();
});

function mountViewport(rotationEnabled = false) {
  let controller: ViewportLockController | null = null;
  let rootNode: HTMLDivElement | null = null;
  function Probe({ enabled }: { enabled: boolean }) {
    const rootRef = useRef<HTMLDivElement | null>(null);
    controller = useViewportLock({
      rootRef,
      rotationEnabled: enabled,
      rotationLockFailedMessage: "Rotation failed",
    });
    return (
      <div
        ref={(node) => {
          rootRef.current = node;
          rootNode = node;
        }}
      />
    );
  }
  const view = render(<Probe enabled={rotationEnabled} />);
  const get = () => {
    if (controller === null) throw new Error("viewport not mounted");
    return controller;
  };
  const root = () => {
    if (rootNode === null) throw new Error("root not mounted");
    return rootNode;
  };
  return {
    get,
    root,
    rerender: (enabled: boolean) => view.rerender(<Probe enabled={enabled} />),
    unmount: view.unmount,
  };
}

describe("useViewportLock", () => {
  it("falls back to viewport fullscreen when requestFullscreen is unsupported and exits cleanly", async () => {
    const harness = mountViewport(false);
    expect(harness.get().fullscreen).toBe(false);
    expect(harness.get().exitFullscreen()).toBe(false);

    act(() => {
      harness.get().toggleFullscreen();
    });
    await waitFor(() => expect(harness.get().fallbackFullscreen).toBe(true));
    expect(harness.get().fullscreen).toBe(true);

    let exited = false;
    act(() => {
      exited = harness.get().exitFullscreen();
    });
    expect(exited).toBe(true);
    expect(harness.get().fullscreen).toBe(false);
    expect(harness.get().fallbackFullscreen).toBe(false);
  });

  it("tracks scoped native fullscreenchange and ignores sibling elements", () => {
    const harness = mountViewport(false);
    const sibling = document.createElement("div");

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => sibling,
    });
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(harness.get().fullscreen).toBe(false);

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => harness.root(),
    });
    act(() => {
      document.dispatchEvent(new Event("fullscreenchange"));
    });
    expect(harness.get().fullscreen).toBe(true);
  });

  it("performs D12 fullscreen-then-lock and surfaces inline errors on lock rejection", async () => {
    const lock = vi.fn(async () => {
      throw new Error("not supported");
    });
    const unlock = vi.fn();
    Object.defineProperty(screen, "orientation", {
      configurable: true,
      value: { type: "portrait-primary", lock, unlock },
    });

    const harness = mountViewport(false);
    harness.rerender(true);

    await waitFor(() => expect(harness.get().rotationError).toBe("Rotation failed: not supported"));
    expect(lock).toHaveBeenCalledWith("portrait-primary");

    harness.rerender(false);
    expect(harness.get().rotationError).toBeNull();
    expect(unlock).toHaveBeenCalled();
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from "vitest";
import { exitFullscreen, isFullscreen, requestFullscreen } from "./fullscreen";

const originalFullscreenElement = Object.getOwnPropertyDescriptor(document, "fullscreenElement");
const originalExitFullscreen = Object.getOwnPropertyDescriptor(document, "exitFullscreen");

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
});

describe("requestFullscreen", () => {
  it("calls the element's requestFullscreen method when present", async () => {
    const element = document.createElement("div");
    const request = vi.fn(async () => {});
    Object.defineProperty(element, "requestFullscreen", {
      configurable: true,
      value: request,
    });

    await expect(requestFullscreen(element)).resolves.toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("returns false when the browser does not support fullscreen", async () => {
    const element = document.createElement("div");

    await expect(requestFullscreen(element)).resolves.toBe(false);
  });

  it("returns false when the request rejects", async () => {
    const element = document.createElement("div");
    Object.defineProperty(element, "requestFullscreen", {
      configurable: true,
      value: vi.fn(async () => {
        throw new Error("denied");
      }),
    });

    await expect(requestFullscreen(element)).resolves.toBe(false);
  });
});

describe("exitFullscreen", () => {
  it("calls document.exitFullscreen when present", async () => {
    const exit = vi.fn(async () => {});
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: exit,
    });

    await exitFullscreen();

    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("swallows unsupported and rejected exits", async () => {
    await expect(exitFullscreen()).resolves.toBeUndefined();

    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: vi.fn(async () => {
        throw new Error("not fullscreen");
      }),
    });

    await expect(exitFullscreen()).resolves.toBeUndefined();
  });
});

describe("isFullscreen", () => {
  it("reads document.fullscreenElement", () => {
    const element = document.createElement("div");
    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => element,
    });
    expect(isFullscreen()).toBe(true);

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => null,
    });
    expect(isFullscreen()).toBe(false);
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import { requestRotationLock, unlockRotation } from "./rotationLock";

describe("requestRotationLock", () => {
  it("reports unsupported when screen.orientation is missing", async () => {
    vi.stubGlobal("screen", {});

    await expect(requestRotationLock("portrait")).resolves.toEqual({
      ok: false,
      reason: "unsupported",
    });
  });

  it("reports unsupported when orientation.lock is missing", async () => {
    vi.stubGlobal("screen", { orientation: {} });

    await expect(requestRotationLock("portrait")).resolves.toEqual({
      ok: false,
      reason: "unsupported",
    });
  });

  it("locks the requested orientation when supported", async () => {
    const lock = vi.fn(async () => {});
    vi.stubGlobal("screen", { orientation: { type: "landscape-primary", lock } });

    await expect(requestRotationLock("landscape-primary")).resolves.toEqual({ ok: true });
    expect(lock).toHaveBeenCalledWith("landscape-primary");
  });

  it("returns the rejection reason instead of throwing", async () => {
    vi.stubGlobal("screen", {
      orientation: {
        lock: vi.fn(async () => {
          throw new Error("not allowed");
        }),
      },
    });

    await expect(requestRotationLock("portrait")).resolves.toEqual({
      ok: false,
      reason: "not allowed",
    });
  });
});

describe("unlockRotation", () => {
  it("unlocks when the browser supports it and ignores failures", () => {
    const unlock = vi.fn();
    vi.stubGlobal("screen", { orientation: { unlock } });

    unlockRotation();
    expect(unlock).toHaveBeenCalledTimes(1);

    vi.stubGlobal("screen", {
      orientation: {
        unlock: () => {
          throw new Error("nope");
        },
      },
    });
    expect(() => unlockRotation()).not.toThrow();

    vi.stubGlobal("screen", {});
    expect(() => unlockRotation()).not.toThrow();
  });
});

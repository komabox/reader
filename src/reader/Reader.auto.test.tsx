// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSettingsFor } from "../settings/defaults";
import { activeSpread, advance, flushPromises, makeSource } from "../test/readerFixtures";
import { Reader } from "./Reader";

afterEach(() => {
  vi.useRealTimers();
});

describe("Reader auto page turning", () => {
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

  it("drives strip auto-scroll via P and stops cleanly at the bottom", async () => {
    await Promise.all([import("../pages/StripView"), import("../controls/ToolbarRail")]);
    vi.useFakeTimers();
    try {
      const base = defaultSettingsFor("desktop");
      const { container } = render(
        <Reader
          source={makeSource()}
          storage={null}
          settings={{
            ...base,
            mode: "strip",
            autoScroll: {
              ...base.autoScroll,
              style: "step",
              stepUnit: "scroll",
              scrollStepPercent: 50,
              interval: 1,
            },
          }}
        />,
      );

      await flushPromises();
      const strip = container.querySelector<HTMLElement>(".kx-strip");
      if (strip === null) throw new Error("strip not rendered");
      Object.defineProperty(strip, "scrollHeight", { configurable: true, value: 200 });
      Object.defineProperty(strip, "clientHeight", { configurable: true, value: 100 });
      strip.scrollTop = 0;

      fireEvent.keyDown(window, { key: "p" });
      await advance(1000);
      expect(strip.scrollTop).toBe(50);

      await advance(1000);
      expect(strip.scrollTop).toBe(100);

      // Reaching the bottom stopped auto-scroll, so the rail shows Play again.
      fireEvent.keyDown(window, { key: "s" });
      await flushPromises();
      expect(screen.getByRole("button", { name: "Play" })).toHaveAttribute("aria-pressed", "false");
    } finally {
      vi.useRealTimers();
    }
  });
});

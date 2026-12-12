import { describe, expect, it, vi } from "vitest";
import { PageLoadTracker } from "./pageState";

describe("PageLoadTracker", () => {
  it("transitions loading → loaded", () => {
    const onChange = vi.fn();
    const t = new PageLoadTracker({ onChange });
    t.start(2, 0);
    expect(t.state(2)).toBe("loading");
    t.loaded(2, 100);
    expect(t.state(2)).toBe("loaded");
    expect(onChange).toHaveBeenLastCalledWith(2, "loaded", 0);
  });

  it("stalls after the watchdog", () => {
    const onChange = vi.fn();
    const t = new PageLoadTracker({ watchdogMs: 10_000, onChange });
    t.start(0, 0);
    t.tick(9_000);
    expect(t.state(0)).toBe("loading");
    t.tick(10_001);
    expect(t.state(0)).toBe("stalled");
    expect(onChange).toHaveBeenLastCalledWith(0, "stalled", 0);
  });

  it("shifts the deadline while paused", () => {
    const t = new PageLoadTracker({ watchdogMs: 10_000 });
    t.start(0, 0);
    t.pause(5_000);
    t.tick(60_000);
    expect(t.state(0)).toBe("loading");
    t.resume(60_000);
    t.tick(64_000);
    expect(t.state(0)).toBe("loading");
    t.tick(65_001);
    expect(t.state(0)).toBe("stalled");
  });

  it("counts retries and restarts loading", () => {
    const t = new PageLoadTracker({ watchdogMs: 10_000 });
    t.start(0, 0);
    t.failed(0, 100);
    expect(t.state(0)).toBe("error");
    expect(t.retry(0, 200)).toBe(1);
    expect(t.state(0)).toBe("loading");
    expect(t.attempt(0)).toBe(1);
    t.failed(0, 300);
    expect(t.retry(0, 400)).toBe(2);
  });

  it("stalls a page immediately without the watchdog", () => {
    const onChange = vi.fn();
    const t = new PageLoadTracker({ watchdogMs: 10_000, onChange });
    t.start(1, 0);
    t.stall(1, 50);
    expect(t.state(1)).toBe("stalled");
    expect(onChange).toHaveBeenLastCalledWith(1, "stalled", 0);
  });

  it("ignores ticks for finished pages", () => {
    const t = new PageLoadTracker({ watchdogMs: 1000 });
    t.start(0, 0);
    t.loaded(0, 500);
    t.tick(5000);
    expect(t.state(0)).toBe("loaded");
  });
});

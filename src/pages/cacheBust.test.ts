import { describe, expect, it } from "vitest";
import { cacheBustUrl } from "./cacheBust";

describe("cacheBustUrl", () => {
  it("adds a retry param", () => {
    expect(cacheBustUrl("/p/1.jpg", 1)).toBe("/p/1.jpg?retry=1");
  });
  it("appends to existing query", () => {
    expect(cacheBustUrl("/p/1.jpg?a=b", 2)).toBe("/p/1.jpg?a=b&retry=2");
  });
  it("keeps the hash last", () => {
    expect(cacheBustUrl("/p/1.jpg#frag", 3)).toBe("/p/1.jpg?retry=3#frag");
  });
  it("is a no-op for attempt 0 or empty urls", () => {
    expect(cacheBustUrl("/p/1.jpg", 0)).toBe("/p/1.jpg");
    expect(cacheBustUrl("", 2)).toBe("");
  });
});

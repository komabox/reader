import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useBlobCache } from "./useBlobCache";

const blob = () => new Blob(["x"], { type: "image/jpeg" });

describe("useBlobCache", () => {
  it("dedupes concurrent loads for the same url", async () => {
    const { result } = renderHook(() => useBlobCache({ maxEntries: 4 }));
    const load = vi.fn(async () => blob());
    const [a, b] = await Promise.all([
      result.current.getOrLoad("/1.jpg", load),
      result.current.getOrLoad("/1.jpg", load),
    ]);
    expect(a).toBe(b);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("evicts the least recently used entry", async () => {
    const { result } = renderHook(() => useBlobCache({ maxEntries: 2 }));
    const load = vi.fn(async () => blob());
    await act(async () => {
      await result.current.getOrLoad("/a", load);
      await result.current.getOrLoad("/b", load);
      await result.current.getOrLoad("/c", load);
    });
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });

  it("refreshes recency on a cache hit", async () => {
    const { result } = renderHook(() => useBlobCache({ maxEntries: 2 }));
    const load = vi.fn(async () => blob());
    await act(async () => {
      await result.current.getOrLoad("/a", load);
      await result.current.getOrLoad("/b", load);
      await result.current.getOrLoad("/a", load);
      await result.current.getOrLoad("/c", load);
    });
    // "/b" is now the oldest and must be the one evicted.
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(result.current.peek("/b")).toBeUndefined();
    expect(result.current.peek("/a")).toBeDefined();
  });

  it("revokes everything on unmount", async () => {
    const { result, unmount } = renderHook(() => useBlobCache());
    await act(async () => {
      await result.current.getOrLoad("/a", async () => blob());
    });
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("revokes every cached url on clear", async () => {
    const { result } = renderHook(() => useBlobCache());
    await act(async () => {
      await result.current.getOrLoad("/a", async () => blob());
      await result.current.getOrLoad("/b", async () => blob());
    });
    act(() => {
      result.current.clear();
    });
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(result.current.peek("/a")).toBeUndefined();
    expect(result.current.peek("/b")).toBeUndefined();
  });
});

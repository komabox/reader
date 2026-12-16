// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makePageAssets } from "../test/readerFixtures";
import type { PageAssetController } from "./usePageAssets";
import { usePageImageSource } from "./usePageImageSource";
import type { PageImageSource, UsePageImageSourceOptions } from "./usePageImageSource";

function mountSource(initial: UsePageImageSourceOptions) {
  let current: PageImageSource | null = null;
  function Probe(props: UsePageImageSourceOptions) {
    current = usePageImageSource(props);
    return null;
  }
  const view = render(<Probe {...initial} />);
  return {
    get: () => {
      if (current === null) throw new Error("source not mounted");
      return current;
    },
    rerender: (next: UsePageImageSourceOptions) => view.rerender(<Probe {...next} />),
    unmount: view.unmount,
  };
}

const page = { index: 0, name: "page-1.jpg" };

describe("usePageImageSource", () => {
  it("retries once after an aborted shared load and forwards lifecycle callbacks", async () => {
    const base = makePageAssets();
    const load = vi
      .fn<PageAssetController["load"]>()
      .mockRejectedValueOnce(new DOMException("aborted", "AbortError"))
      .mockResolvedValueOnce("blob:page-1");
    const assets: PageAssetController = {
      ...base,
      load,
      markStart: vi.fn(),
      markLoaded: vi.fn(),
      markFailed: vi.fn(),
      retry: vi.fn(),
    };
    const harness = mountSource({ chapterId: "c1", page, assets });

    await waitFor(() => expect(harness.get().src).toBe("blob:page-1"));
    expect(load).toHaveBeenCalledTimes(2);
    expect(assets.markStart).toHaveBeenCalledWith(0);
    expect(assets.markFailed).not.toHaveBeenCalled();

    act(() => {
      harness.get().onLoad({ width: 100, height: 200 });
      harness.get().onError();
      harness.get().onRetry();
    });
    expect(assets.markLoaded).toHaveBeenCalledWith("c1", 0, { width: 100, height: 200 });
    expect(assets.markFailed).toHaveBeenCalledWith("c1", 0);
    expect(assets.retry).toHaveBeenCalledWith(0);
  });

  it("reloads with a new URL and aborts the previous load when the attempt changes", async () => {
    const base = makePageAssets();
    const signals: AbortSignal[] = [];
    const load = vi.fn<PageAssetController["load"]>((url, signal) => {
      signals.push(signal);
      return Promise.resolve(`blob:${url}`);
    });
    const markStart = vi.fn<PageAssetController["markStart"]>();
    const assets: PageAssetController = {
      ...base,
      load,
      markStart,
      urlFor: (item) => `/pages/${item.name}`,
    };
    const harness = mountSource({ chapterId: "c1", page, assets });

    await waitFor(() => expect(harness.get().src).toBe("blob:/pages/page-1.jpg"));
    expect(markStart).toHaveBeenCalledTimes(1);

    const retried: PageAssetController = {
      ...assets,
      urlFor: (item) => `/pages/${item.name}?retry=1`,
    };
    harness.rerender({ chapterId: "c1", page, assets: retried });

    await waitFor(() => expect(harness.get().src).toBe("blob:/pages/page-1.jpg?retry=1"));
    expect(markStart).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.calls[1]?.[0]).toBe("/pages/page-1.jpg?retry=1");
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);
  });

  it("aborts the in-flight load on unmount and ignores late resolution", async () => {
    const base = makePageAssets();
    let resolveLoad: ((value: string) => void) | null = null;
    const signals: AbortSignal[] = [];
    const load = vi.fn<PageAssetController["load"]>((_url, signal) => {
      signals.push(signal);
      return new Promise<string>((resolve) => {
        resolveLoad = resolve;
      });
    });
    const markFailed = vi.fn<PageAssetController["markFailed"]>();
    const assets: PageAssetController = {
      ...base,
      load,
      markStart: vi.fn(),
      markFailed,
    };
    const harness = mountSource({ chapterId: "c1", page, assets });

    expect(load).toHaveBeenCalledTimes(1);
    harness.unmount();
    expect(signals[0]?.aborted).toBe(true);

    await act(async () => {
      resolveLoad?.("blob:late");
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(markFailed).not.toHaveBeenCalled();
  });

  it("marks a non-abort load failure without retrying", async () => {
    const base = makePageAssets();
    const load = vi.fn<PageAssetController["load"]>().mockRejectedValue(new Error("network down"));
    const markFailed = vi.fn<PageAssetController["markFailed"]>();
    const assets: PageAssetController = {
      ...base,
      load,
      markStart: vi.fn(),
      markFailed,
    };
    mountSource({ chapterId: "c1", page, assets });

    await waitFor(() => expect(markFailed).toHaveBeenCalledWith("c1", 0));
    expect(load).toHaveBeenCalledTimes(1);
  });
});

// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from "vitest";
import type { ReaderChapter } from "../types";
import { createKomaboxSource } from "./index";

interface FetchCall {
  url: string;
  init: RequestInit | undefined;
}

interface FetchStub {
  calls: FetchCall[];
  fetchImpl: typeof fetch;
}

function stubFetch(handler: (url: string) => Response): FetchStub {
  const calls: FetchCall[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url);
  }) as typeof fetch;
  return { calls, fetchImpl };
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    json: async () => body,
    blob: async () => new Blob([JSON.stringify(body)]),
  } as unknown as Response;
}

function blobResponse(text: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    blob: async () => new Blob([text], { type: "image/jpeg" }),
    json: async () => {
      throw new SyntaxError("not json");
    },
  } as unknown as Response;
}

function brokenJsonResponse(status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: "OK",
    json: async () => {
      throw new SyntaxError("unexpected end of input");
    },
  } as unknown as Response;
}

function firstCall(calls: FetchCall[]): FetchCall {
  const call = calls[0];
  if (!call) throw new Error("expected a fetch call");
  return call;
}

function readHeaders(init: RequestInit | undefined): Record<string, string> {
  const headers = init?.headers;
  if (!headers) return {};
  if (headers instanceof Headers) return Object.fromEntries(headers.entries());
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  return { ...headers };
}

const placeholderPayload = {
  releaseToken: "rel",
  ready: false,
  isPlaceholder: true,
  pageCount: 2,
  pages: [
    { index: 2, name: "002.jpg" },
    { index: 5, name: "005.jpg" },
  ],
  provider: "torbox",
  state: "downloading",
  progress: 1.4,
  speedBps: 1_048_576,
  peers: 3,
  seeders: 5,
  message: "warming up",
};

const readyPayload = {
  releaseToken: "rel",
  ready: true,
  isPlaceholder: false,
  pageCount: 1,
  pages: [{ index: 0, name: "001.jpg" }],
};

const chapterPlaceholder: ReaderChapter = { id: "rel", pages: [] };
const signal = () => new AbortController().signal;

describe("createKomaboxSource", () => {
  it("sends a bearer token, forwards the signal and builds the encoded pages URL", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(placeholderPayload));
    const source = createKomaboxSource({
      releaseToken: "rel/with space",
      baseUrl: "https://box.test",
      uncached: "v1",
      apiToken: "secret",
      fetchImpl,
    });
    const controller = new AbortController();

    const chapter = await source.loadChapter({ chapterId: "ignored", signal: controller.signal });

    expect(calls).toHaveLength(1);
    const call = firstCall(calls);
    expect(call.url).toBe("https://box.test/api/v1/stream/rel%2Fwith%20space/pages?uncached=v1");
    expect(readHeaders(call.init).Authorization).toBe("Bearer secret");
    expect(call.init?.signal).toBe(controller.signal);
    expect(chapter.id).toBe("rel/with space");
    expect(chapter.baseUrl).toBe("https://box.test");
  });

  it("omits the Authorization header when no api token is configured", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(readyPayload));
    const source = createKomaboxSource({ releaseToken: "rel", apiToken: "", fetchImpl });

    await source.loadChapter({ signal: signal() });

    expect(readHeaders(firstCall(calls).init).Authorization).toBeUndefined();
    expect(firstCall(calls).url).toBe("/api/v1/stream/rel/pages");
  });

  it("maps a placeholder payload to ready:false, pages and transfer state", async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse(placeholderPayload));
    const source = createKomaboxSource({ releaseToken: "rel", fetchImpl });

    const chapter = await source.loadChapter({ signal: signal() });

    expect(chapter.ready).toBe(false);
    expect(chapter.pages).toEqual([
      { index: 2, name: "002.jpg" },
      { index: 5, name: "005.jpg" },
    ]);
    expect(chapter.transfer).toEqual({
      state: "downloading",
      progress: 1,
      speedBps: 1_048_576,
      peers: 3,
      seeders: 5,
      message: "warming up",
    });
    expect(chapter.prev).toBeUndefined();
    expect(chapter.next).toBeUndefined();
  });

  it("clamps a negative progress value to zero", async () => {
    const { fetchImpl } = stubFetch(() =>
      jsonResponse({ ...placeholderPayload, progress: -0.5, message: undefined }),
    );
    const source = createKomaboxSource({ releaseToken: "rel", fetchImpl });

    const chapter = await source.loadChapter({ signal: signal() });

    expect(chapter.transfer?.progress).toBe(0);
  });

  it("maps a ready payload to pages with ready:true and no transfer state", async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse(readyPayload));
    const source = createKomaboxSource({ releaseToken: "rel", fetchImpl });

    const chapter = await source.loadChapter({ signal: signal() });

    expect(chapter.ready).toBe(true);
    expect(chapter.pages).toEqual([{ index: 0, name: "001.jpg" }]);
    expect(chapter.transfer).toBeUndefined();
  });

  it("builds page URLs without exposing the api token", () => {
    const source = createKomaboxSource({
      releaseToken: "rel/with space",
      baseUrl: "https://box.test/",
      uncached: "abc 123",
      apiToken: "secret",
    });

    const url = source.resolvePageUrl({ index: 3, name: "003.jpg" }, chapterPlaceholder);

    expect(url).toBe(
      "https://box.test/api/v1/stream/rel%2Fwith%20space/pages/3?uncached=abc%20123",
    );
    expect(url).not.toContain("secret");
    expect(url).not.toContain("token=");
  });

  it("defaults page URLs to the same origin", () => {
    const source = createKomaboxSource({ releaseToken: "rel" });

    expect(source.resolvePageUrl({ index: 0, name: "001.jpg" }, chapterPlaceholder)).toBe(
      "/api/v1/stream/rel/pages/0",
    );
  });

  it("fetchPage sends auth, forwards the signal and returns a Blob", async () => {
    const { calls, fetchImpl } = stubFetch(() => blobResponse("image-bytes"));
    const source = createKomaboxSource({ releaseToken: "rel", apiToken: "secret", fetchImpl });
    const fetchPage = source.fetchPage;
    if (!fetchPage) throw new Error("fetchPage must be defined");
    const controller = new AbortController();

    const blob = await fetchPage("/api/v1/stream/rel/pages/1", { signal: controller.signal });

    expect(blob).toBeInstanceOf(Blob);
    expect(await blob.text()).toBe("image-bytes");
    expect(readHeaders(firstCall(calls).init).Authorization).toBe("Bearer secret");
    expect(firstCall(calls).init?.signal).toBe(controller.signal);
  });

  it("fetchPage omits auth when no api token is configured", async () => {
    const { calls, fetchImpl } = stubFetch(() => blobResponse("image-bytes"));
    const source = createKomaboxSource({ releaseToken: "rel", fetchImpl });
    const fetchPage = source.fetchPage;
    if (!fetchPage) throw new Error("fetchPage must be defined");

    await fetchPage("/api/v1/stream/rel/pages/1", { signal: signal() });

    expect(readHeaders(firstCall(calls).init).Authorization).toBeUndefined();
  });

  it("fetchPage rejects non-2xx with a meaningful status message", async () => {
    const { fetchImpl } = stubFetch(() => blobResponse("", 503));
    const source = createKomaboxSource({ releaseToken: "rel", apiToken: "secret", fetchImpl });
    const fetchPage = source.fetchPage;
    if (!fetchPage) throw new Error("fetchPage must be defined");

    await expect(fetchPage("/api/v1/stream/rel/pages/1", { signal: signal() })).rejects.toThrow(
      /Komabox page request failed.*status 503/i,
    );
  });

  it("rejects a non-2xx pages response with a meaningful status message", async () => {
    const { fetchImpl } = stubFetch(() => jsonResponse({}, 404));
    const source = createKomaboxSource({ releaseToken: "rel", fetchImpl });

    await expect(source.loadChapter({ signal: signal() })).rejects.toThrow(
      /Komabox pages request failed.*status 404/i,
    );
  });

  it("rejects an invalid JSON pages response with a status message", async () => {
    const { fetchImpl } = stubFetch(() => brokenJsonResponse(200));
    const source = createKomaboxSource({ releaseToken: "rel", fetchImpl });

    await expect(source.loadChapter({ signal: signal() })).rejects.toThrow(
      /Komabox pages response was not valid JSON.*status 200/i,
    );
  });

  it("defines refreshChapter and requests the same pages URL", async () => {
    const { calls, fetchImpl } = stubFetch(() => jsonResponse(readyPayload));
    const source = createKomaboxSource({
      releaseToken: "rel",
      baseUrl: "https://box.test",
      uncached: "v1",
      apiToken: "secret",
      fetchImpl,
    });
    const refreshChapter = source.refreshChapter;
    if (!refreshChapter) throw new Error("refreshChapter must be defined");

    const chapter = await refreshChapter({ signal: signal() });

    expect(chapter.id).toBe("rel");
    expect(calls).toHaveLength(1);
    expect(firstCall(calls).url).toBe("https://box.test/api/v1/stream/rel/pages?uncached=v1");
    expect(readHeaders(firstCall(calls).init).Authorization).toBe("Bearer secret");
  });

  it("falls back to globalThis.fetch at call time", async () => {
    const globalFetch = vi.fn(async () => jsonResponse(readyPayload));
    vi.stubGlobal("fetch", globalFetch);
    const source = createKomaboxSource({ releaseToken: "rel" });

    await source.loadChapter({ signal: signal() });

    expect(globalFetch).toHaveBeenCalledTimes(1);
  });
});

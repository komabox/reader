// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import type { ReaderChapter, ReaderPage, ReaderSource, TransferStatus } from "../types";

/**
 * Options for {@link createKomaboxSource}.
 *
 * @example
 * ```ts
 * const source = createKomaboxSource({
 *   releaseToken: "abc123",
 *   baseUrl: "https://komabox.example",
 *   apiToken: "client-api-token",
 * });
 * ```
 */
export interface KomaboxSourceOptions {
  /** Release token identifying the remote chapter. */
  releaseToken: string;
  /** Origin of the Komabox server; defaults to `""` (same origin). */
  baseUrl?: string;
  /** Cache-busting value appended as `?uncached=…` when supplied. */
  uncached?: string;
  /** Client API token, sent as `Authorization: Bearer <token>`. */
  apiToken?: string;
  /** Injectable fetch implementation for tests or custom auth. */
  fetchImpl?: typeof fetch;
  /** Placeholder polling interval in milliseconds; defaults to 2500. */
  pollIntervalMs?: number;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function clampProgress(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function buildAuthHeaders(apiToken: string | undefined): Record<string, string> {
  return apiToken ? { Authorization: `Bearer ${apiToken}` } : {};
}

function pagesUrl(baseUrl: string, encodedToken: string, uncached: string | undefined): string {
  const query = uncached === undefined ? "" : `?uncached=${encodeURIComponent(uncached)}`;
  return `${baseUrl}/api/v1/stream/${encodedToken}/pages${query}`;
}

function malformed(status: number): Error {
  return new Error(`Komabox pages response was malformed (status ${status})`);
}

function mapPages(value: unknown, status: number): ReaderPage[] {
  if (!Array.isArray(value)) throw malformed(status);
  return value.map((entry) => {
    if (!isRecord(entry)) throw malformed(status);
    const index = readNumber(entry.index);
    const name = readString(entry.name);
    if (index === undefined || name === undefined) throw malformed(status);
    return { index, name };
  });
}

function mapTransfer(payload: JsonRecord): TransferStatus | undefined {
  const state = readString(payload.state);
  const progress = readNumber(payload.progress);
  if (state === undefined && progress === undefined) return undefined;

  const transfer: TransferStatus = {
    state: state ?? "unknown",
    progress: clampProgress(progress ?? 0),
  };

  const speedBps = readNumber(payload.speedBps);
  if (speedBps !== undefined) transfer.speedBps = speedBps;
  const peers = readNumber(payload.peers);
  if (peers !== undefined) transfer.peers = peers;
  const seeders = readNumber(payload.seeders);
  if (seeders !== undefined) transfer.seeders = seeders;
  const message = readString(payload.message);
  if (message !== undefined) transfer.message = message;

  return transfer;
}

function mapChapter(payload: unknown, releaseToken: string, status: number): ReaderChapter {
  if (!isRecord(payload)) throw malformed(status);

  const pages = mapPages(payload.pages, status);
  const transfer = mapTransfer(payload);

  return {
    id: releaseToken,
    pages,
    ready: payload.isPlaceholder !== true,
    ...(transfer ? { transfer } : null),
  };
}

async function readChapter(
  options: KomaboxSourceOptions,
  baseUrl: string,
  encodedToken: string,
  pages: string,
  signal: AbortSignal,
): Promise<ReaderChapter> {
  const doFetch = options.fetchImpl ?? globalThis.fetch;
  const response = await doFetch(pages, {
    headers: buildAuthHeaders(options.apiToken),
    signal,
  });

  if (!response.ok) {
    throw new Error(
      `Komabox pages request failed with status ${response.status}${
        response.statusText ? ` ${response.statusText}` : ""
      }`,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    throw new Error(`Komabox pages response was not valid JSON (status ${response.status})`, {
      cause: error,
    });
  }

  const chapter = mapChapter(payload, options.releaseToken, response.status);
  const uncached = options.uncached;
  return {
    ...chapter,
    ...(baseUrl ? { baseUrl } : null),
    url: pagesUrl(baseUrl, encodedToken, uncached),
  };
}

/**
 * Creates a {@link ReaderSource} backed by the Komabox streaming API.
 *
 * Uses `GET /api/v1/stream/{releaseToken}/pages` for chapter metadata and
 * `GET /api/v1/stream/{releaseToken}/pages/{pageIndex}` for page images.
 * `refreshChapter` is always available so placeholders can poll until the
 * release is ready.
 */
export function createKomaboxSource(options: KomaboxSourceOptions): ReaderSource {
  const releaseToken = options.releaseToken;
  const encodedToken = encodeURIComponent(releaseToken);
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? "");

  const load = (signal: AbortSignal) =>
    readChapter(
      options,
      baseUrl,
      encodedToken,
      pagesUrl(baseUrl, encodedToken, options.uncached),
      signal,
    );

  return {
    loadChapter: ({ signal }) => load(signal),
    refreshChapter: ({ signal }) => load(signal),
    resolvePageUrl: (page) => {
      const uncached = options.uncached;
      const query = uncached === undefined ? "" : `?uncached=${encodeURIComponent(uncached)}`;
      return `${baseUrl}/api/v1/stream/${encodedToken}/pages/${page.index}${query}`;
    },
    fetchPage: async (url, { signal }) => {
      const doFetch = options.fetchImpl ?? globalThis.fetch;
      const response = await doFetch(url, {
        headers: buildAuthHeaders(options.apiToken),
        signal,
      });

      if (!response.ok) {
        throw new Error(
          `Komabox page request failed with status ${response.status}${
            response.statusText ? ` ${response.statusText}` : ""
          }`,
        );
      }

      return response.blob();
    },
  };
}

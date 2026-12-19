# Adapters

A `ReaderSource` is the only integration point. It answers two questions: which chapter to load, and where the bytes for a page come from. The reader owns layout, navigation, retries, caching, and settings.

## Static images

For images served from the same origin, return pages and resolve their URLs. The default page loader fetches each URL, so the URL must return image bytes and must be CORS-readable when it is cross-origin.

```tsx
import { Reader } from "komabox-reader";
import type { ReaderSource } from "komabox-reader";
import "komabox-reader/styles.css";

const source: ReaderSource = {
  async loadChapter({ chapterId }) {
    const id = chapterId ?? "ch1";
    return {
      id,
      number: 1,
      name: "Chapter 1",
      pages: [
        { index: 0, name: "001.jpg", width: 1200, height: 1800 },
        { index: 1, name: "002.jpg", width: 1200, height: 1800 },
      ],
      next: { id: "ch2", name: "Chapter 2" },
    };
  },
  resolvePageUrl: (page) => `${import.meta.env.BASE_URL}pages/ch1/${page.name}`,
};

export function ReaderPage() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="ch1" />
    </div>
  );
}
```

If the pages are data URLs or Blobs you already hold, set `page.url` or return a data URL from `resolvePageUrl`, and supply a local loader:

```ts
import type { ReaderSource } from "komabox-reader";

const source: ReaderSource = {
  // ...loadChapter and resolvePageUrl...
  async fetchPage(url, { signal }) {
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");
    return fetch(url, { signal }).then((response) => response.blob()); // data: URLs work without a network
  },
};
```

A complete generated-SVG version lives in [`examples/basic/src/fixtures.ts`](https://github.com/komabox/reader/blob/main/examples/basic/src/fixtures.ts).

## Authenticated API

Use `fetchPage` whenever credentials, signed URLs, or decoding are needed. Page bytes are turned into object URLs by the reader, so an `Authorization` header never has to be placed in an `<img src>`.

```tsx
import type { ReaderChapter, ReaderSource } from "komabox-reader";

function createApiSource(token: string): ReaderSource {
  const headers = { Authorization: `Bearer ${token}` };

  return {
    async loadChapter({ chapterId, signal }) {
      const response = await fetch(`/api/chapters/${chapterId ?? "1"}`, { headers, signal });
      if (!response.ok) throw new Error(`Chapter failed (${response.status})`);
      return (await response.json()) as ReaderChapter;
    },

    resolvePageUrl: (page, chapter) =>
      `/api/chapters/${encodeURIComponent(chapter.id)}/pages/${page.index}`,

    async fetchPage(url, { signal }) {
      const response = await fetch(url, { headers, signal });
      if (!response.ok) throw new Error(`Page failed (${response.status})`);
      return response.blob();
    },
  };
}
```

Return `ready: false` and a `transfer` object while a chapter is still being prepared. The reader shows progress and calls `refreshChapter` until `ready` flips:

```ts
// Inside loadChapter, while the chapter is still being prepared:
return {
  id,
  pages: [],
  ready: false,
  transfer: { state: "downloading", progress: 0.42, speedBps: 1_048_576 },
};
```

## Komabox streaming adapter

Import from the subpath export, not the package root:

```tsx
import { Reader } from "komabox-reader";
import { createKomaboxSource } from "komabox-reader/komabox";
import "komabox-reader/styles.css";

const source = createKomaboxSource({
  releaseToken: "release-token",
  baseUrl: "https://komabox.example",
  apiToken: "client-api-token", // never the admin key
});

export function KomaboxReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="release-token" theme="dark" />
    </div>
  );
}
```

`createKomaboxSource(options)` implements the streaming contract:

| Option           | Type           | Default            | Notes                                                                                |
| ---------------- | -------------- | ------------------ | ------------------------------------------------------------------------------------ |
| `releaseToken`   | `string`       | required           | Release token; also used as the reader chapter id.                                   |
| `baseUrl`        | `string`       | `""` (same origin) | Trailing slashes are stripped.                                                       |
| `uncached`       | `string`       | —                  | Appended as `?uncached=…` to metadata and page URLs.                                 |
| `apiToken`       | `string`       | —                  | Sent as `Authorization: Bearer <token>` on both requests.                            |
| `fetchImpl`      | `typeof fetch` | global `fetch`     | Injectable for tests or custom auth.                                                 |
| `pollIntervalMs` | `number`       | `2500`             | Accepted for source-level parity; the reader's own `pollIntervalMs` governs polling. |

It requests `GET /api/v1/stream/{releaseToken}/pages` for metadata and `GET /api/v1/stream/{releaseToken}/pages/{pageIndex}` for images. `refreshChapter` is always present, `isPlaceholder: true` becomes `ready: false`, and transfer fields map to `TransferStatus`. While placeholder mode is active the reader polls `refreshChapter` and, when `page` is uncontrolled, jumps to page 0 when the release becomes ready.

## Chapter lists

Implement `loadChapterList` and drive the chapter from your own state. The chapter panel calls the source when it opens and passes the selected `ChapterRef` to `onChapterRequest`.

```tsx
import type { ReaderChapter, ReaderSource } from "komabox-reader";
import { useState } from "react";

const source: ReaderSource = {
  async loadChapter({ chapterId, signal }) {
    const response = await fetch(`/api/chapters/${chapterId ?? "1"}`, { signal });
    return (await response.json()) as ReaderChapter;
  },
  resolvePageUrl: (page, chapter) => `/api/chapters/${chapter.id}/pages/${page.name}`,
  async loadChapterList(signal) {
    const response = await fetch("/api/chapters", { signal });
    const items = (await response.json()) as Array<{
      id: string;
      number: number;
      name: string;
    }>;
    return items.map(({ id, number, name }) => ({ id, number, name }));
  },
};

function RoutedReader() {
  const [chapterId, setChapterId] = useState("1");

  return (
    <Reader
      source={source}
      chapterId={chapterId}
      onChapterRequest={(ref) => setChapterId(ref.id)}
    />
  );
}
```

The reader decides whether a selection is `prev` or `next` from the list order and calls `onChapterRequest` with that direction, so the same handler serves the toolbar, end card, `[`/`]` keys, and the panel.

The panel filters entries by their `name`/`number`/`id` label and sorts by chapter number, newest first by default. When a host already has a canonical pre-sorted list, set `ChapterRef.order` (higher = newer) so Newest shows host order and Oldest reverses it; omitted `order` falls back to `number`. When it opens, the panel scrolls the current chapter into the center of the list. Override the control copy with `messages.searchChapters`, `messages.sortNewest`, `messages.sortOldest`, and `messages.noChaptersMatch`.

### Rich chapter rows

`ChapterRef.content` renders custom markup inside the chapter button while `name` stays the accessible and serializable label. This is how a flat list can show volume and scanlator badges:

```tsx
async loadChapterList(signal) {
  const releases = await fetchReleases(signal);
  return releases.map((release) => ({
    id: `${release.volume}:${release.number}:${release.group}`,
    number: release.number,
    name: `Vol. ${release.volume} Ch. ${release.number} — ${release.group}`,
    content: (
      <span className="my-chapter-row">
        <strong>Ch. {release.number}</strong>
        <span className="my-chapter-row__group">{release.group}</span>
      </span>
    ),
  }));
}
```

`content` is a `ReactNode`, so it is not serializable. Keep it out of refs that you persist, send to a worker, or store in a cache; the flat `name`/`number`/`id` label covers those cases.

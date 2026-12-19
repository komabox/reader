# Quickstart

Get `komabox-reader` rendering a chapter in three steps.

## 1. Install

```bash
npm install komabox-reader
```

Or with pnpm:

```bash
pnpm add komabox-reader
```

React 19 and React DOM 19 are peer dependencies; there are no other runtime dependencies.

## 2. Implement a `ReaderSource`

`ReaderSource` is the only contract between your app and the reader. At minimum, implement `loadChapter` and `resolvePageUrl`. Add `loadChapterList` to populate the chapter panel, and `fetchPage` if pages need auth headers or local decoding.

```ts
import type { ChapterRef, ReaderChapter, ReaderSource } from "komabox-reader";

export const source: ReaderSource = {
  async loadChapter({ chapterId, signal }): Promise<ReaderChapter> {
    const response = await fetch(`/api/chapters/${chapterId ?? "1"}`, { signal });
    if (!response.ok) throw new Error(`Chapter failed (${response.status})`);
    return response.json();
  },
  resolvePageUrl: (page) => `/api/pages/${page.name}`,
  async loadChapterList(signal): Promise<ChapterRef[]> {
    const response = await fetch("/api/chapters", { signal });
    if (!response.ok) throw new Error(`Chapter list failed (${response.status})`);
    return response.json();
  },
};
```

Pass the `AbortSignal` through to every async call so chapter switches cancel in-flight requests cleanly.

### Expected response shapes

`loadChapter` resolves to a `ReaderChapter` whose `pages` array is in reading order (0-based `index`):

```json
{
  "id": "1",
  "number": 1,
  "name": "First Encounter",
  "pages": [
    { "index": 0, "name": "001.jpg", "width": 1200, "height": 1800 },
    { "index": 1, "name": "002.jpg", "width": 1200, "height": 1800 }
  ],
  "prev": null,
  "next": { "id": "2", "number": 2, "name": "Second Chapter" }
}
```

`width` and `height` are optional, but providing them reserves layout space before images download and lets double-page mode identify landscape spreads ahead of time. `loadChapterList` returns an array of `ChapterRef` objects (`{ id, number?, name?, order? }`).

## 3. Render the reader

Import the scoped stylesheet once and wrap `<Reader>` in a container with an explicit height:

```tsx
import { Reader } from "komabox-reader";
import "komabox-reader/styles.css";
import { source } from "./source";

export function MangaReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="1" theme="dark" />
    </div>
  );
}
```

### Try it without a backend

If you already have image URLs in memory or in `public/`, you don't need an API endpoint:

```tsx
import { Reader } from "komabox-reader";
import type { ReaderSource } from "komabox-reader";
import "komabox-reader/styles.css";

const staticSource: ReaderSource = {
  async loadChapter() {
    return {
      id: "ch-1",
      number: 1,
      name: "Chapter 1",
      pages: [
        { index: 0, name: "001.jpg", url: "/manga/ch-1/001.jpg" },
        { index: 1, name: "002.jpg", url: "/manga/ch-1/002.jpg" },
      ],
    };
  },
  resolvePageUrl: (page) => page.url ?? "",
};

export function LocalReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={staticSource} initialChapterId="ch-1" />
    </div>
  );
}
```

When each `ReaderPage` sets its own `url`, the reader uses it directly before falling back to `resolvePageUrl`.

## Common first tweaks

Most manga hosts configure reading defaults and listen to progress right away:

```tsx
<Reader
  source={source}
  initialChapterId="1"
  defaultSettings={{ direction: "rtl", mode: "double" }}
  onPageChange={(page, chapter) => {
    // `page` is 0-based; display or store as needed.
    console.log(`Reading ${chapter.id}, page ${page + 1}`);
  }}
/>
```

### Controlled vs uncontrolled

- **Uncontrolled:** pass `initialChapterId` and `initialPage` to let the reader manage location internally.
- **Controlled:** pass `chapterId` (with `onChapterRequest`) and/or `page` (with `onPageChange`) when your router or state store owns the location.
- **Settings:** pass `defaultSettings` to set host defaults while keeping built-in `localStorage` persistence, or pass `settings` and `onSettingsChange` to take full control.

## Next steps

- [Adapters](adapters.md) — static files, authenticated APIs, Komabox streaming, and rich chapter lists
- [Settings & persistence](settings.md) — reading modes, auto-scroll, precedence, and storage
- [Touch, gestures & mobile](gestures.md) — tap zones, drags, scrubbing, fullscreen, and rotation lock
- [Theming](theming.md) — `--kx-*` design tokens, dark/light themes, and scoped CSS
- [Recipes](recipes.md) — routers, progress sync, slots, and Next.js `"use client"`
- [API reference](api.md) — every prop, type, setting, and DOM hook

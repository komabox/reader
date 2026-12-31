# Introduction

**`komabox-reader`** is a headless-friendly manga and comic reader for React 19. It owns the entire reading surface—layouts, gestures, keyboard navigation, settings, loading resilience, and accessibility—while leaving chapters, page bytes, authentication, and routing completely in your app's hands.

## Why komabox-reader?

Manga and comic readers share a set of tricky interaction details:

- **Manga-aware layouts** — single page, double-page spreads with cover offset (`G`), automatic standalone spreads for landscape images, and continuous long strip with aspect-ratio reservation and windowed page mounting.
- **Responsive input & auto-advance** — RTL/LTR progression, edge tap zones, finger-following drag previews with edge resistance, keyboard shortcuts, progress-bar scrubbing, and tab-aware auto-scroll / auto page-turn.
- **Resilient loading** — abortable chapter switches, object-URL blob caching across layout changes, a stall watchdog, offline reconnect retries, cache-busted manual retries, and `ready: false` transfer polling.
- **Accessibility & mobile polish** — focus-trapped dialogs, screen-reader live announcements, reduced-motion handling, and a fixed viewport-layer fullscreen fallback on iPhone Safari.

`komabox-reader` packages these mechanics behind `<Reader>` and a small `ReaderSource` contract, with one scoped stylesheet and no runtime dependencies beyond React 19.

## At a glance

Implement `ReaderSource`, import the scoped stylesheet, and render `<Reader>` inside any sized container:

```tsx
import { Reader } from "komabox-reader";
import type { ReaderSource } from "komabox-reader";
import "komabox-reader/styles.css";

const source: ReaderSource = {
  async loadChapter({ chapterId, signal }) {
    const res = await fetch(`/api/chapters/${chapterId ?? "1"}`, { signal });
    if (!res.ok) throw new Error(`Chapter failed (${res.status})`);
    return res.json();
  },
  resolvePageUrl: (page) => `/api/pages/${page.name}`,
};

export function MangaReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="1" defaultSettings={{ direction: "rtl" }} />
    </div>
  );
}
```

## Separation of concerns

| `komabox-reader` owns                           | Your app owns                                 |
| ----------------------------------------------- | --------------------------------------------- |
| Spread & long-strip layout engine               | Chapter list, metadata, and reading order     |
| Tap zones, drags, swipes, and keyboard bindings | Page storage, CDN URLs, or local/stream bytes |
| Settings UI, normalization, and local storage   | Authentication, cookies, and API headers      |
| Progress bar, chapter panel, Help, and end card | Routing, URLs, and library navigation         |
| Page caching, stall watchdog, and retry UI      | Server-side progress sync or user accounts    |

## Core concepts

1. **`ReaderSource`** — the sole data boundary. Implement `loadChapter` and `resolvePageUrl` to start; add `fetchPage` for auth or decoding, `loadChapterList` for the chapter panel, and `refreshChapter` for streaming transfers.
2. **Progressive control** — chapter, page, and settings work uncontrolled out of the box and switch to controlled mode whenever you pass `chapterId`, `page`, or `settings`.
3. **Scoped UI contract** — customize colours and metrics through `--kx-*` variables and `data-*` hooks on `.kx-reader`, override copy through `messages` and `labels`, and extend chrome through `slots` (`header`, `toolbarExtra`, `comments`, `empty`, `endCard`).

## Requirements & browser support

- **Runtime:** React 19 and React DOM 19 (ESM-only, code-split lazy panels and long-strip view, no extra runtime dependencies).
- **Layout:** Wrap `<Reader>` in a container with an explicit height (the reader fills `height: 100%`).
- **Browsers:** Evergreen Chrome, Edge, Firefox, and Safari, plus iOS Safari 16+. Fullscreen and screen-orientation lock are feature-detected, with a fixed viewport-layer fullscreen fallback on iPhone WebKit.

## Where to go next

| Goal                                        | Resource                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------ |
| Read a CBZ online in your browser           | [Free online CBZ reader](https://komabox.github.io/reader/read)                |
| Try the reader right now                    | [Live demo](https://komabox.github.io/reader/demo)                             |
| Render your first chapter in 3 steps        | [Quickstart](quickstart.md)                                                    |
| Connect static files, auth APIs, or Komabox | [Adapters](adapters.md)                                                        |
| Configure modes, defaults, and storage      | [Settings & persistence](settings.md)                                          |
| Understand touch, drags, and mobile quirks  | [Touch, gestures & mobile](gestures.md)                                        |
| Match your app's design system              | [Theming](theming.md)                                                          |
| Translate every label and message           | [Localization & copy](localization.md)                                         |
| Wire up routers, slots, or Next.js          | [Recipes](recipes.md)                                                          |
| Look up every prop, type, and DOM hook      | [API reference](api.md)                                                        |
| Inspect a runnable third-party integration  | [`examples/basic`](https://github.com/komabox/reader/tree/main/examples/basic) |

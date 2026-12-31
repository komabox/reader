# komabox-reader

A React manga reader library, utilized in [Komabox](https://github.com/Komabox/Komabox). It provides a full-featured reading surface for any host that can supply a chapter list and page URLs.

- Paged and long-strip layouts
- RTL progression, auto-scroll, gestures, and keyboard shortcuts
- Settings, progress, and chapter navigation
- Accessible load and error states
- One scoped stylesheet with `--kx-*` visual tokens
- No other runtime dependencies beyond React

It is built for hosts that already have a library, API, or torrent stream and just need a dependable reader surface.

**Read a CBZ online:** Try the free browser-based CBZ reader at [komabox.github.io/reader/read](https://komabox.github.io/reader/read) — drop a `.cbz` archive or an image folder and read it locally, with nothing uploaded.

## Install

```bash
npm i komabox-reader
```

## Quickstart

```tsx
import { Reader } from "komabox-reader";
import type { ChapterRef, ReaderChapter, ReaderSource } from "komabox-reader";
import "komabox-reader/styles.css";

const source: ReaderSource = {
  async loadChapter({ chapterId, signal }): Promise<ReaderChapter> {
    const res = await fetch(`/api/chapters/${chapterId ?? "1"}`, { signal });
    if (!res.ok) throw new Error(`Chapter request failed (${res.status})`);
    return res.json();
  },
  resolvePageUrl: (page) => `/api/pages/${page.name}`,
  async loadChapterList(signal): Promise<ChapterRef[]> {
    const res = await fetch("/api/chapters", { signal });
    return res.json();
  },
};

export function MangaReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="1" theme="dark" />
    </div>
  );
}
```

The reader fills its container, so give that container a height. `initialChapterId` and `initialPage` are the uncontrolled entry points; use `chapterId` and `page` when your router owns the location. See [the API reference](docs/api.md) for every prop and type.

## The `ReaderSource` contract

```ts
interface ReaderSource {
  loadChapter(req: { chapterId?: string; signal: AbortSignal }): Promise<ReaderChapter>;
  resolvePageUrl(page: ReaderPage, chapter: ReaderChapter): string;
  refreshChapter?(req: { chapterId?: string; signal: AbortSignal }): Promise<ReaderChapter>;
  fetchPage?(url: string, init: { signal: AbortSignal }): Promise<Blob>;
  loadChapterList?(signal: AbortSignal): Promise<ChapterRef[]>;
}
```

`loadChapter` returns the chapter's pages in reading order. `resolvePageUrl` is used only when a page has no `url` of its own (`page.url ?? source.resolvePageUrl(page, chapter)`). `fetchPage` lets you add authentication or local decoding; without it the reader fetches each URL and expects an image response. `refreshChapter` is polled while a chapter reports `ready: false`, which is how transfer placeholders become readable. `loadChapterList` powers the chapter panel. Honour the abort signal in every async method.

## Documentation

Full docs are hosted at [komabox.github.io/reader](https://komabox.github.io/reader/) and built directly from `docs/`:

| Document                                     | Contents                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| [Introduction](docs/intro.md)                | Architecture boundary, requirements, and browser support                        |
| [Quickstart](docs/quickstart.md)             | Install, `ReaderSource` setup, and controlled vs uncontrolled basics            |
| [Adapters](docs/adapters.md)                 | Static images, authenticated APIs, the Komabox streaming adapter, chapter lists |
| [Settings & persistence](docs/settings.md)   | Reading modes, auto-scroll, precedence, custom storage, and device defaults     |
| [Touch, gestures & mobile](docs/gestures.md) | Tap zones, drags/swipes, progress scrubbing, fullscreen fallback, rotation lock |
| [Theming](docs/theming.md)                   | Public `--kx-*` token table, dark/light, `data-theme`, scoped CSS               |
| [Localization & copy](docs/localization.md)  | Overriding `messages` and `labels` with a complete i18n example                 |
| [Recipes](docs/recipes.md)                   | Routers, server-persisted settings, placeholders, slots, Next.js `use client`   |
| [API reference](docs/api.md)                 | Every `<Reader>` prop, source method, data type, setting, and DOM hook          |
| [Keyboard](docs/keyboard.md)                 | Complete keymap, resolution rules, and Help dialog copy overrides               |
| [Troubleshooting](docs/troubleshooting.md)   | Container height, CORS, stalls/offline retries, SSR, and iOS Safari caveats     |

A runnable third-party consumer lives in [`examples/basic`](examples/basic). Run `pnpm dev` from the repo root to view it with hot reload for both the example and the library source.

Copy that lives outside `ReaderMessages` is overridable through `labels`: the Help dialog (`labels.shortcuts`) and the settings panel's schema labels (`labels.settings`). See [the API reference](docs/api.md#copy-labels-and-slots).

## Website

The Docusaurus homepage, live demo, and docs site live in [`website`](website) and render `docs/` directly. Run `pnpm website:dev` from the repo root to build the library and start the site.

## License

MIT. See [LICENSE](LICENSE). You can use, modify, and redistribute it, including commercially.

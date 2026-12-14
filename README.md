# @erid3/komabox-reader

A React manga reader library, utilized in [Komabox](https://github.com/Komabox/Komabox). It provides a full-featured reading surface for any host that can supply a chapter list and page URLs.

- Paged and long-strip layouts
- RTL progression, auto-scroll, gestures, and keyboard shortcuts
- Settings, progress, and chapter navigation
- Accessible load and error states
- One scoped stylesheet with `--kx-*` visual tokens
- No other runtime dependencies beyond React

It is built for hosts that already have a library, API, or torrent stream and just need a dependable reader surface.

## Install

```bash
npm i @erid3/komabox-reader
```

## Quickstart

```tsx
import { Reader } from "@erid3/komabox-reader";
import type { ChapterRef, ReaderChapter, ReaderSource } from "@erid3/komabox-reader";
import "@erid3/komabox-reader/styles.css";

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

| Document                     | Contents                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------- |
| [API reference](docs/api.md) | Every `<Reader>` prop, source method, data type, setting, and default           |
| [Adapters](docs/adapters.md) | Static images, authenticated APIs, the Komabox streaming adapter, chapter lists |
| [Theming](docs/theming.md)   | Public `--kx-*` token table, dark/light, `data-theme`, scoped CSS               |
| [Keyboard](docs/keyboard.md) | Appendix A keymap and how to override the shortcut sheet copy                   |
| [Recipes](docs/recipes.md)   | Routers, server-persisted settings, placeholders, Next.js `use client`          |

A runnable third-party consumer lives in [`examples/basic`](examples/basic). Run `pnpm dev` from the repo root to view it with hot reload for both the example and the library source.

Copy that lives outside `ReaderMessages` is overridable through `labels`: the shortcut sheet (`labels.shortcuts`) and the settings panel's schema labels (`labels.settings`). See [the API reference](docs/api.md#copy-labels-and-slots).

## Website

The Docusaurus homepage and starter docs live in [`website`](website). Run `pnpm website:dev` from the repo root to build the library and start the site.

## Browser support

Targets evergreen Chrome, Edge, Firefox, and Safari, plus iOS Safari 16 and newer. The reader relies on CSS custom properties, `aspect-ratio`, Pointer Events, `ResizeObserver`, and `AbortController`. Fullscreen and screen-orientation lock are feature-detected; rotation lock is only offered where the browser exposes it, and a failed lock is reported inline.

The package entry stays under the 45 kB entry/initial-closure budget enforced by `scripts/check-closure.mjs`. `ProgressBar`, the settings/chapters/shortcuts panels, the toolbar rail, the chapter selector, the end card, and the long-strip layout are lazy chunks loaded on first use, so that literal budget is not the total JavaScript fetched on first paint. The comments panel is rendered inline because its body is a host slot.

## Releasing

Releases are tag-driven. Bump `version` in `package.json`, commit it on `main`, and push a matching tag:

```bash
git tag v0.3.0
git push origin main v0.3.0
```

The `Release` workflow checks the tag, reruns the CI suite, and stages the package with npm trusted publishing (OIDC). Nothing is public yet: a maintainer approves the staged version with 2FA (`npm stage list`, then `npm stage approve <stage-id>`, or the Staged Packages tab on npmjs.com), and re-running the workflow creates the GitHub release. No npm token is stored in the repository; the one-time trusted-publisher setup is documented in [`AGENTS.md`](AGENTS.md#releasing).

## License

MIT. See [LICENSE](LICENSE). You can use, modify, and redistribute it, including commercially.

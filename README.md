# @erid3/komabox-reader

A React manga reader that stays out of your data layer. It renders paged and long-strip layouts, right-to-left progression, auto-scroll, tap zones, keyboard shortcuts, settings, progress, chapter navigation, and accessible load/error states, while your app supplies chapters and page bytes through a small `ReaderSource` interface. The package ships one scoped stylesheet and no runtime dependencies beyond React 19; every visual token is a `--kx-*` custom property, and the reader's copy is overridable. It is built for hosts that already have a library, an API or a torrent stream and just need a dependable reader surface.

## Install

```bash
pnpm add @erid3/komabox-reader react react-dom
```

React and React DOM are peer dependencies (`>=19`). TypeScript types are bundled. The package is ESM-only (`"type": "module"` with `import` exports); there is no CommonJS build.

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

## Browser support

Targets evergreen Chrome, Edge, Firefox, and Safari, plus iOS Safari 16 and newer. The reader relies on CSS custom properties, `aspect-ratio`, Pointer Events, `ResizeObserver`, and `AbortController`. Fullscreen and screen-orientation lock are feature-detected; rotation lock is only offered where the browser exposes it, and a failed lock is reported inline.

The package entry stays under the 45 kB entry/initial-closure budget enforced by `scripts/check-closure.mjs`. `ProgressBar`, the settings/chapters/shortcuts panels, the toolbar rail, the chapter selector, the end card, and the long-strip layout are lazy chunks loaded on first use, so that literal budget is not the total JavaScript fetched on first paint. The comments panel is rendered inline because its body is a host slot.

## Releasing

Releases are manual; there is no automated versioning or publish workflow.

1. Bump `version` in `package.json` by hand (semver).
2. From a clean `main` checkout, run the full verification sequence:

   ```bash
   pnpm install --frozen-lockfile
   pnpm lint
   pnpm format:check
   pnpm typecheck
   pnpm test --coverage
   pnpm build
   pnpm exec publint
   pnpm exec attw --pack .
   pnpm --dir examples/basic build
   pnpm --dir examples/basic test
   ```

3. Publish:

   ```bash
   pnpm release
   ```

   `pnpm release` builds the package and runs `pnpm publish`, which picks up `publishConfig.access: "public"` from `package.json`.

`CI` runs on every push and pull request: install, lint, format check, typecheck, tests with coverage, build, `publint`, `attw`, and the example consumer's build and tests.

### Authentication

Publishing requires npm credentials with rights for the `@erid3` scope, for example through `npm login` or an `NPM_TOKEN` in your local `.npmrc`. Never commit tokens or credentials.

## License

MIT. See [LICENSE](LICENSE). You can use, modify, and redistribute it, including commercially.

This package is an independent, clean-room implementation of the reader behaviour described in its public specification. It is not a copy or a line-by-line port of any AGPL-3.0 application code; it was written from the behavioural spec so that it can be distributed under MIT.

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

| Document | Contents |
| --- | --- |
| [API reference](docs/api.md) | Every `<Reader>` prop, source method, data type, setting, and default |
| [Adapters](docs/adapters.md) | Static images, authenticated APIs, the Komabox streaming adapter, chapter lists |
| [Theming](docs/theming.md) | Full `--kx-*` table, dark/light, `data-theme`, scoped CSS |
| [Keyboard](docs/keyboard.md) | Appendix A keymap and how to override the shortcut sheet copy |
| [Recipes](docs/recipes.md) | Routers, server-persisted settings, placeholders, Next.js `use client` |

A runnable third-party consumer lives in [`examples/basic`](examples/basic). Run `pnpm dev` from the repo root to view it with hot reload for both the example and the library source.

Copy that lives outside `ReaderMessages` is overridable through `labels`: the shortcut sheet (`labels.shortcuts`) and the settings panel's schema labels (`labels.settings`). See [the API reference](docs/api.md#copy-labels-and-slots).

## Browser support

Targets evergreen Chrome, Edge, Firefox, and Safari, plus iOS Safari 16 and newer. The reader relies on CSS custom properties, `aspect-ratio`, Pointer Events, `ResizeObserver`, and `AbortController`. Fullscreen and screen-orientation lock are feature-detected; rotation lock is only offered where the browser exposes it, and a failed lock is reported inline.

The package entry stays under the 45 kB entry/initial-closure budget enforced by `scripts/check-closure.mjs`. Optional UI, including `ProgressBar`, the settings/chapters/comments/shortcuts panels, the toolbar rail, and the end card, is a lazy chunk loaded on first use, so that literal budget is not the total JavaScript fetched on first paint.

## Releasing

This repository uses [Changesets](https://github.com/changesets/changesets) and two GitHub Actions workflows.

1. Add a changeset to the pull request that changes behaviour:

   ```bash
   pnpm changeset
   ```

   Choose the bump (`patch`, `minor` or `major`) and write a one-line summary, then commit the generated file under `.changeset/` with the change.

2. `CI` runs on every push and pull request: install, lint, typecheck, tests with coverage, build, `publint`, `attw`, and the example consumer's build and tests.

3. `Release` runs on every push to `main`. When a push contains changesets, `changesets/action` opens or updates a **chore: version packages** pull request with bumped versions and a generated `CHANGELOG.md`. Merging that pull request runs `pnpm run release` (`pnpm build && changeset publish`), so the bundle is rebuilt with the bumped version before publishing to npm with a provenance attestation and creating the GitHub release. The workflow passes `pnpm run release` as a single command because `changesets/action` executes its `publish` input without a shell; the `&&` lives inside the `release` script instead. `pnpm check:release` asserts that shape in CI and in the release workflow.

### Secrets and permissions

The `Release` workflow requires the repository secret `NPM_TOKEN`: an npm automation or granular token with publish rights for the `@erid3` scope. The workflow exposes that secret to the publish step as the `NODE_AUTH_TOKEN` environment variable; `actions/setup-node` with `registry-url: https://registry.npmjs.org` writes the `.npmrc` entry that reads that variable for authentication. The workflow requests `id-token: write` so npm can attach the provenance attestation (also enabled by `publishConfig.provenance` in `package.json`), plus `contents: write` and `pull-requests: write` so the action can push the version commit and open the release pull request.

Add the token under **Settings → Secrets and variables → Actions → New repository secret**. Never commit it. The repository must also allow GitHub Actions to create pull requests (**Settings → Actions → General**).

To publish manually from a clean `main` checkout:

```bash
pnpm install --frozen-lockfile
pnpm release
```

`pnpm release` builds the package first, then publishes with `changeset publish`.

## License

MIT. See [LICENSE](LICENSE). You can use, modify, and redistribute it, including commercially.

This package is an independent, clean-room implementation of the reader behaviour described in its public specification. It is not a copy or a line-by-line port of any AGPL-3.0 application code; it was written from the behavioural spec so that it can be distributed under MIT.

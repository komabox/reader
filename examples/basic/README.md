# Basic example

Minimal Vite + React 19 consumer of `komabox-reader` running completely offline with generated SVG pages (6 chapters, 39 pages).

It demonstrates a **controlled host**:

- `chapterId` and `page` driven by React state via `onChapterRequest` and `onPageChange`
- `settings` controlled with `Partial<ReaderSettings>` and `storage={null}` (the reader fills omitted fields from device defaults and emits the complete normalized object through `onSettingsChange`)
- An offline `ReaderSource` implementing `loadChapter`, `resolvePageUrl`, `fetchPage`, and `loadChapterList`

## Running

From the repository root:

```bash
pnpm dev                         # hot-reload against library src/
```

To test against the built package (`dist/`), as CI does:

```bash
pnpm build
pnpm --dir examples/basic dev    # serve against dist/
pnpm --dir examples/basic build  # typecheck + Vite build
pnpm --dir examples/basic test   # Vitest consumer tests
```

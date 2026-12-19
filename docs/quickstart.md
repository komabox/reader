# Quickstart

Get `komabox-reader` rendering a chapter in three steps.

## 1. Install

```bash
pnpm add komabox-reader
```

Or with npm:

```bash
npm install komabox-reader
```

React 19 and React DOM 19 are peer dependencies.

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

### Controlled vs uncontrolled

- Pass `initialChapterId` and `initialPage` when the reader should manage navigation state internally.
- Pass `chapterId` (with `onChapterRequest`) and/or `page` (with `onPageChange`) when your router or app state owns the current location.
- Pass `defaultSettings` to set host defaults (such as `{ direction: "rtl" }`) while keeping built-in `localStorage` persistence, or pass `settings` and `onSettingsChange` to take full control.

## Next steps

- [Adapters](adapters.md) — static files, authenticated APIs, Komabox streaming, and rich chapter lists
- [Settings & persistence](settings.md) — reading modes, auto-scroll, precedence, and storage
- [Theming](theming.md) — `--kx-*` design tokens, dark/light themes, and scoped CSS
- [API reference](api.md) — every prop, type, setting, and DOM hook

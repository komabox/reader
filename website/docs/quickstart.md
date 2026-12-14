---
sidebar_position: 2
title: Quickstart
---

# Quickstart

## Install

```bash
pnpm add @erid3/komabox-reader
```

## Implement a source

```ts
import type { ChapterRef, ReaderChapter, ReaderSource } from "@erid3/komabox-reader";

export const source: ReaderSource = {
  async loadChapter({ chapterId, signal }): Promise<ReaderChapter> {
    const response = await fetch(`/api/chapters/${chapterId ?? "1"}`, { signal });
    if (!response.ok) throw new Error(`Chapter failed (${response.status})`);
    return response.json();
  },
  resolvePageUrl: (page) => `/api/pages/${page.name}`,
  async loadChapterList(signal): Promise<ChapterRef[]> {
    const response = await fetch("/api/chapters", { signal });
    return response.json();
  },
};
```

## Render the reader

```tsx
import { Reader } from "@erid3/komabox-reader";
import "@erid3/komabox-reader/styles.css";
import { source } from "./source";

export function MangaReader() {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="1" theme="dark" />
    </div>
  );
}
```

The reader fills its container, so the wrapper must have a height. Use `chapterId` and
`page` when your router owns the location; use `initialChapterId` and `initialPage`
otherwise.

## Next

- [Live demo](./demo)
- [Reference](./reference)

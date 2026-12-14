---
sidebar_position: 4
title: Reference
---

# Reference

## ReaderSource

```ts
interface ReaderSource {
  loadChapter(req: { chapterId?: string; signal: AbortSignal }): Promise<ReaderChapter>;
  resolvePageUrl(page: ReaderPage, chapter: ReaderChapter): string;
  refreshChapter?(req: { chapterId?: string; signal: AbortSignal }): Promise<ReaderChapter>;
  fetchPage?(url: string, init: { signal: AbortSignal }): Promise<Blob>;
  loadChapterList?(signal: AbortSignal): Promise<ChapterRef[]>;
}
```

`loadChapter` returns pages in reading order. `resolvePageUrl` is used only when a page has
no `url` of its own. `fetchPage` lets you add authentication or local decoding.
`refreshChapter` is polled while a chapter reports `ready: false`.

## Chapter loading modes

- Use `loadChapter` alone for a fixed chapter.
- Add `refreshChapter` when a chapter is still transferring and reports `ready: false`.
- Add `fetchPage` when page bytes need auth headers or local decoding.
- Add `loadChapterList` to power the chapter panel.

## Settings precedence

Controlled `settings` beat persisted storage, which beats `defaultSettings`, which beats
device defaults. Supplying `settings` disables persistence. Pass `storage={null}` to ignore
persisted values entirely.

## Core props

| Prop               | Type                       | Notes                                      |
| ------------------ | -------------------------- | ------------------------------------------ |
| `source`           | `ReaderSource`             | Required. All chapter and page access.     |
| `chapterId`        | `string`                   | Controlled chapter.                        |
| `initialChapterId` | `string`                   | Uncontrolled starting chapter.             |
| `page`             | `number`                   | Controlled page, 0-based.                  |
| `initialPage`      | `number`                   | Uncontrolled starting page.                |
| `settings`         | `Partial<ReaderSettings>`  | Controlled settings; disables persistence. |
| `defaultSettings`  | `Partial<ReaderSettings>`  | Host defaults without taking control.      |
| `storage`          | `ReaderStorage \| null`    | Persisted settings storage.                |
| `onPageChange`     | `(page, chapter) => void`  | Reading progress callback.                 |
| `onChapterRequest` | `(ref, direction) => void` | Host-driven chapter navigation.            |
| `theme`            | `"dark" \| "light"`        | Reader colour theme.                       |
| `messages`         | `Partial<ReaderMessages>`  | User-visible copy.                         |
| `labels`           | `ReaderLabels`             | Shortcut sheet and settings labels.        |
| `slots`            | `ReaderSlots`              | Host-rendered extension points.            |

## Full documentation

- [API reference](https://github.com/komabox/reader/blob/main/docs/api.md)
- [Adapters](https://github.com/komabox/reader/blob/main/docs/adapters.md)
- [Theming](https://github.com/komabox/reader/blob/main/docs/theming.md)
- [Keyboard](https://github.com/komabox/reader/blob/main/docs/keyboard.md)
- [Recipes](https://github.com/komabox/reader/blob/main/docs/recipes.md)

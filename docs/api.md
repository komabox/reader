# API reference

`Reader`, `version`, `SETTINGS_VERSION`, and the public types below are exported from the package root. The Komabox adapter is the exception: it lives at `komabox-reader/komabox`.

```ts
import {
  Reader, // also the default export
  version,
} from "komabox-reader";
import type {
  ChapterRef,
  ReaderChapter,
  ReaderError,
  ReaderLabels,
  ReaderPage,
  ReaderProps,
  ReaderSettings,
  ReaderSlots,
  ReaderSource,
  ReaderStorage,
  TransferStatus,
} from "komabox-reader";
import "komabox-reader/styles.css";
```

`Reader` renders `role="region"` and fills its container (`height: 100%`), so the host must give that container a height.

## `<Reader>` props

| Prop               | Type                                                               | Default                        | Notes                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source`           | `ReaderSource`                                                     | required                       | All chapter and page access.                                                                                                                                                     |
| `chapterId`        | `string`                                                           | —                              | Controlled chapter. Takes precedence over `initialChapterId`.                                                                                                                    |
| `initialChapterId` | `string`                                                           | —                              | Uncontrolled starting chapter.                                                                                                                                                   |
| `page`             | `number`                                                           | —                              | Controlled page, 0-based.                                                                                                                                                        |
| `initialPage`      | `number`                                                           | `0`                            | Uncontrolled starting page, clamped to the chapter.                                                                                                                              |
| `settings`         | `Partial<ReaderSettings>`                                          | —                              | Controlled settings; the reader stops writing persisted settings.                                                                                                                |
| `defaultSettings`  | `Partial<ReaderSettings>`                                          | —                              | Layered over device defaults before stored settings are applied.                                                                                                                 |
| `onSettingsChange` | `(next: ReaderSettings) => void`                                   | —                              | Fires with the complete normalized object after any settings change. Echo it back into `settings` when controlled.                                                               |
| `storage`          | `ReaderStorage \| null`                                            | `localStorage`                 | Synchronous storage. Pass `null` to disable persistence. Falls back safely when access throws.                                                                                   |
| `storageKey`       | `string`                                                           | `"komabox.reader.settings.v1"` | Key used for persisted settings.                                                                                                                                                 |
| `onPageChange`     | `(page: number, chapter: ReaderChapter) => void`                   | —                              | Fires when the reading page changes. Paged: the reading-order first page of the spread. Strip: the topmost visible page. Not called for the initial page.                        |
| `onChapterRequest` | `(chapter: ChapterRef, direction: "prev" \| "next") => void`       | —                              | The reader asks the host to load another chapter; the host updates `chapterId`.                                                                                                  |
| `onHome`           | `(event: MouseEvent) => void`                                      | —                              | Adds a home action at the top of the toolbar rail; omitted with `homeHref` hides it. Clicking a link calls this with the event so a router can call `preventDefault()`.          |
| `homeHref`         | `string`                                                           | —                              | Renders the home action as a link to this URL; omitted with `onHome` hides it.                                                                                                   |
| `onBook`           | `(event: MouseEvent) => void`                                      | —                              | Adds a book-details action to the toolbar rail; omitted with `bookHref` hides it. Clicking a link calls this with the event so a router can call `preventDefault()`.             |
| `bookHref`         | `string`                                                           | —                              | Renders the book-details action as a link to this URL; omitted with `onBook` hides it.                                                                                           |
| `onError`          | `(error: ReaderError) => void`                                     | —                              | Chapter load failures and page failures. Offline page failures are reported as stalled with the connection message and retried automatically when the browser comes back online. |
| `onNotify`         | `(message: string, level: "info" \| "success" \| "error") => void` | —                              | Declared in the public type; the reader does not emit notifications yet.                                                                                                         |
| `theme`            | `"dark" \| "light"`                                                | `"dark"`                       | Sets `data-theme` on the root.                                                                                                                                                   |
| `messages`         | `Partial<ReaderMessages>`                                          | English defaults               | User-visible copy, merged over the defaults.                                                                                                                                     |
| `labels`           | `ReaderLabels`                                                     | —                              | Overrides for copy outside `ReaderMessages`: the Help dialog and the settings panel schema labels.                                                                               |
| `slots`            | `ReaderSlots`                                                      | —                              | Host-rendered extension points.                                                                                                                                                  |
| `className`        | `string`                                                           | —                              | Appended to `kx-reader`.                                                                                                                                                         |
| `style`            | `CSSProperties`                                                    | —                              | Merged last onto the root, so it wins over computed variables.                                                                                                                   |
| `pollIntervalMs`   | `number`                                                           | `2500`                         | How often `refreshChapter` is polled while `ready === false`.                                                                                                                    |
| `watchdogMs`       | `number`                                                           | `10000`                        | Page-load stall watchdog.                                                                                                                                                        |
| `mountWindow`      | `number`                                                           | `2`                            | Spreads mounted on each side of the current one.                                                                                                                                 |

## Controlled vs uncontrolled

- **Chapter.** Pass `chapterId` and update it from `onChapterRequest` for a router-owned location. Pass `initialChapterId` and let the reader keep its own state otherwise. A source may call back with `prev`/`next` refs from the chapter object.
- **Page.** Pass `page` and update it from `onPageChange` when progress belongs to the host. `initialPage` is the uncontrolled variant. `onPageChange` also fires for controlled turns even before your state catches up.
- **Settings.** Pass `settings` to own the object; the reader then stops writing storage and reports changes through `onSettingsChange`. It still reads persisted/default values to fill any fields you omit — add `storage={null}` if even that should be ignored. Leave `settings` out to let the reader persist to `storage` (or `localStorage`) under `storageKey`. `defaultSettings` supplies host defaults without taking control.

### Settings precedence

From highest to lowest:

1. `settings` (controlled) — merged over the current stored/default state.
2. Persisted settings read from `storage[storageKey]`, accepted only when `version` is absent or equal to `1`.
3. `defaultSettings` layered over the device defaults.
4. `defaultSettingsFor(device)`, where a coarse pointer or a viewport under 640 px selects phone defaults.

Corrupt JSON, blocked storage, and stale versions fall back silently to defaults. Supplying `storage={null}` disables all persistence.

## `ReaderSource`

| Member            | Signature                                            | Required | Behaviour                                                                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadChapter`     | `({ chapterId?, signal }) => Promise<ReaderChapter>` | yes      | Return pages in reading order. Reject to show the chapter error surface with retry.                                                                                                                                          |
| `resolvePageUrl`  | `(page, chapter) => string`                          | yes      | Used only when `page.url` is absent.                                                                                                                                                                                         |
| `refreshChapter`  | `({ chapterId?, signal }) => Promise<ReaderChapter>` | no       | Polled every `pollIntervalMs` while the loaded chapter has `ready: false`. When `ready` flips, the reader switches to page 0 if `page` is uncontrolled.                                                                      |
| `fetchPage`       | `(url, { signal }) => Promise<Blob>`                 | no       | Fetch page bytes yourself, for auth headers or local decoding. Without it the reader calls `fetch(url, { signal })` and requires `response.ok`. Bytes are cached as object URLs, so credentials never appear in `<img src>`. |
| `loadChapterList` | `(signal) => Promise<ChapterRef[]>`                  | no       | Fills the chapter panel, which filters by label, sorts newest-first by default, and centers the current chapter when it opens. Without it the panel shows an empty list.                                                     |

Honour the `AbortSignal` in every request. Page retries append `?retry=N` (or `&retry=N`) to the resolved URL, preserving existing query strings and hash fragments.

## Page and chapter types

### `ReaderPage`

| Field       | Type      | Required | Notes                                                                                                                                                                                                                                                                                             |
| ----------- | --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index`     | `number`  | yes      | 0-based position in reading order. Must match array position.                                                                                                                                                                                                                                     |
| `name`      | `string`  | yes      | Accessible name, usually the archive entry name. Used as the image `alt`.                                                                                                                                                                                                                         |
| `url`       | `string`  | no       | Direct image URL. Takes precedence over `resolvePageUrl`.                                                                                                                                                                                                                                         |
| `width`     | `number`  | no       | Intrinsic width, used to reserve layout and detect landscape pages. Optional: when `width` and `height` are omitted, the loaded image's natural dimensions are used to detect landscape pages and size the page box.                                                                              |
| `height`    | `number`  | no       | Intrinsic height, same purpose. Optional: when `width` and `height` are omitted, the loaded image's natural dimensions are used to detect landscape pages and size the page box.                                                                                                                  |
| `landscape` | `boolean` | no       | Explicit landscape override; otherwise inferred when `width > height`. When neither the flag nor dimensions are supplied, a page is treated as landscape after load when its natural width exceeds its natural height. Landscape pages get their own spread and render standalone in double mode. |

### `ChapterRef`

`{ id: string; number?: string | number; order?: string | number; name?: string; url?: string; content?: ReactNode }`. The chapter panel renders `content` when present and otherwise labels entries by `name`, then `number`, then `id`. The resolved label stays the button's accessible name, so keep it meaningful when supplying custom content. When `order` is present it is compared instead of `number` for the newest/oldest toggle, with higher values newer; equal keys preserve the host's array order.

### `TransferStatus`

| Field      | Type     | Notes                                 |
| ---------- | -------- | ------------------------------------- |
| `state`    | `string` | Source-defined, e.g. `"downloading"`. |
| `progress` | `number` | 0..1; clamped by the reader.          |
| `speedBps` | `number` | Optional bytes per second.            |
| `peers`    | `number` | Optional peer count.                  |
| `seeders`  | `number` | Optional seeder count.                |
| `message`  | `string` | Optional host-provided status line.   |

### `ReaderChapter`

| Field      | Type                 | Notes                                                                      |
| ---------- | -------------------- | -------------------------------------------------------------------------- |
| `id`       | `string`             | Required.                                                                  |
| `pages`    | `ReaderPage[]`       | Required; may be empty, which renders the empty slot.                      |
| `number`   | `string \| number`   | Display metadata.                                                          |
| `name`     | `string`             | Display metadata.                                                          |
| `volume`   | `string`             | Display metadata for end cards.                                            |
| `baseUrl`  | `string`             | Available to your source; not interpreted by the reader.                   |
| `url`      | `string`             | Chapter URL metadata; not interpreted by the reader.                       |
| `prev`     | `ChapterRef \| null` | Enables previous-chapter controls when non-null.                           |
| `next`     | `ChapterRef \| null` | Enables next-chapter controls and end-card navigation when non-null.       |
| `ready`    | `boolean`            | `false` puts the reader into placeholder/transfer mode and starts polling. |
| `transfer` | `TransferStatus`     | Progress shown by the transfer banner while `ready` is false.              |

### `ReaderError`

`{ kind: "chapter" | "page"; message: string; page?: number; cause?: unknown }`. `page` is the 0-based page index for page failures.

### `ReaderStorage`

```ts
interface ReaderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
```

Any synchronous `localStorage`-compatible object works. Reads and writes never throw out of the reader.

## Settings

`ReaderSettings` is the complete normalized shape. All fields are required when you supply a full controlled object.

| Field                          | Type                                              | Desktop default | Phone default  | Normalization                                                                                                                                                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------- | --------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`                      | `1`                                               | `1`             | `1`            | An explicit wrong version resets normalization to device defaults.                                                                                                                                                                                                                                               |
| `mode`                         | `"single" \| "double" \| "strip"`                 | `"double"`      | `"single"`     | Unknown values fall back.                                                                                                                                                                                                                                                                                        |
| `direction`                    | `"ltr" \| "rtl"`                                  | `"ltr"`         | `"ltr"`        | Paged gestures and arrow keys swap.                                                                                                                                                                                                                                                                              |
| `gap`                          | `number`                                          | `0`             | `0`            | Integer `0..32`; long strip only, paged spreads ignore it.                                                                                                                                                                                                                                                       |
| `offsetDoublePage`             | `boolean`                                         | `false`         | `false`        | Double mode only; starts page 1 alone.                                                                                                                                                                                                                                                                           |
| `pageTurnAnimation`            | `boolean`                                         | `true`          | `true`         | Paged modes only; adjacent turns slide and drags follow the finger.                                                                                                                                                                                                                                              |
| `pagedImageSize`               | `"fit-screen" \| "fit-width" \| "original"`       | `"fit-screen"`  | `"fit-screen"` |                                                                                                                                                                                                                                                                                                                  |
| `stripImageSize`               | `"fit-width" \| "fit-height" \| "original"`       | `"fit-width"`   | `"fit-width"`  | See below.                                                                                                                                                                                                                                                                                                       |
| `stripWidth`                   | `number`                                          | `70`            | `100`          | `10..100`, snapped to 5% steps.                                                                                                                                                                                                                                                                                  |
| `stretchSmallImages`           | `boolean`                                         | `false`         | `false`        | Offered on desktop when the image size is not `original`.                                                                                                                                                                                                                                                        |
| `autoScroll.style`             | `"continuous" \| "step"`                          | `"continuous"`  | `"continuous"` |                                                                                                                                                                                                                                                                                                                  |
| `autoScroll.speed`             | `number`                                          | `120`           | `150`          | `20..500` px/s, snapped to 10.                                                                                                                                                                                                                                                                                   |
| `autoScroll.stepUnit`          | `"scroll" \| "page"`                              | `"scroll"`      | `"scroll"`     |                                                                                                                                                                                                                                                                                                                  |
| `autoScroll.scrollStepPercent` | `number`                                          | `80`            | `80`           | `10..100`, snapped to 10.                                                                                                                                                                                                                                                                                        |
| `autoScroll.interval`          | `number`                                          | `4`             | `4`            | Integer `1..30` seconds.                                                                                                                                                                                                                                                                                         |
| `autoScroll.pageTurnInterval`  | `number`                                          | `10`            | `8`            | Integer `1..60` seconds.                                                                                                                                                                                                                                                                                         |
| `lockRotation`                 | `boolean`                                         | `false`         | `false`        | Only shown when the browser can lock orientation.                                                                                                                                                                                                                                                                |
| `progressBar`                  | `"left" \| "top" \| "right" \| "bottom" \| "off"` | `"left"`        | `"left"`       | Segments map to spreads, and the track can be clicked or dragged to scrub. Earlier spreads keep a dim accent trail, and hovering or keyboard-focusing a segment shows its page number and thickens the track inward from the edge. Top/bottom mirror in RTL. The track stays visible when the chrome auto-hides. |
| `scrollStep.unit`              | `"percent" \| "pixels"`                           | `"percent"`     | `"percent"`    |                                                                                                                                                                                                                                                                                                                  |
| `scrollStep.percent`           | `number`                                          | `80`            | `80`           | `10..100`, snapped to 10.                                                                                                                                                                                                                                                                                        |
| `scrollStep.pixels`            | `number`                                          | `600`           | `800`          | `50..2000`, snapped to 50.                                                                                                                                                                                                                                                                                       |
| `scrollStyle`                  | `"smooth" \| "instant"`                           | `"smooth"`      | `"smooth"`     | Long strip on desktop. Progress jumps and chapter changes are always instant; a held key always scrolls instantly.                                                                                                                                                                                               |
| `zoom`                         | `number`                                          | `1`             | `1`            | Reserved for a future release; normalized to `1`.                                                                                                                                                                                                                                                                |

In `double` mode, a detected landscape page—including a double-page spread image whose natural width exceeds its natural height—is shown alone, fitted to the viewport like a single page. Explicit `width`/`height` metadata takes precedence over loaded-image measurements.

The exported aliases `ReadingMode`, `PageDirection`, `PagedImageSize`, `StripImageSize`, `AutoScrollStyle`, `StepUnit`, `ScrollStepUnit`, `ScrollStyle`, `ProgressBarPosition`, and `DeviceClass` describe the same unions.

### `stripImageSize: "fit-height"`

Each page box becomes one full strip/stage height: the strip is absolutely inset in the reader, so `100%` height means one reader viewport, with the chrome overlaid on top rather than subtracted. Width is derived from the page's aspect ratio and capped by `stripWidth`. Pages remain stacked vertically and scroll as one continuous strip. This is different from `fit-width`, where the page box spans `stripWidth` and height follows the aspect ratio, and from `original`, which uses the intrinsic image size capped to the strip.

## Copy, labels, and slots

### `ReaderMessages`

Every string is host-overridable via `messages`. Templates use `{page}`, `{total}`, `{number}`, and `{name}`.

| Key                                     | Default                                    |
| --------------------------------------- | ------------------------------------------ |
| `readerRegion`                          | `"Comic reader"`                           |
| `pageOf`                                | `"Page {page} of {total}"`                 |
| `loading`                               | `"Loading chapter…"`                       |
| `loadingPage`                           | `"Loading page {page}"`                    |
| `pageFailed`                            | `"Page {page} couldn't load"`              |
| `pageStalled`                           | `"Page {page} is taking too long"`         |
| `retry`                                 | `"Retry"`                                  |
| `prevPage` / `nextPage`                 | `"Previous page"` / `"Next page"`          |
| `prevChapter` / `nextChapter`           | `"Previous chapter"` / `"Next chapter"`    |
| `prevChapterShort` / `nextChapterShort` | `"Prev"` / `"Next"`                        |
| `settings` / `chapters` / `comments`    | `"Settings"` / `"Chapters"` / `"Comments"` |
| `searchChapters`                        | `"Search chapters"`                        |
| `sortNewest` / `sortOldest`             | `"Newest"` / `"Oldest"`                    |
| `noChaptersMatch`                       | `"No chapters match your search."`         |
| `home` / `book`                         | `"Home"` / `"Book details"`                |
| `fullscreen` / `exitFullscreen`         | `"Enter fullscreen"` / `"Exit fullscreen"` |
| `close`                                 | `"Close"`                                  |
| `endOfChapter`                          | `"End of chapter"`                         |
| `chapterNumber`                         | `"Chapter {number}"`                       |
| `chapterLabel`                          | `"Ch. {number}: {name}"`                   |
| `transferInProgress`                    | `"Transfer in progress"`                   |
| `play` / `pause`                        | `"Play"` / `"Pause"`                       |
| `retryConnection`                       | `"Retry connection"`                       |
| `rotationLockFailed`                    | `"Couldn't lock the screen orientation"`   |
| `help`                                  | `"Help"`                                   |
| `shortcuts`                             | `"Keyboard shortcuts"`                     |
| `jumpToPage`                            | `"Jump to page {page}"`                    |
| `emptyChapter`                          | `"This chapter has no pages"`              |

### `ReaderLabels`

`labels.shortcuts` covers the Help dialog: the keyboard shortcuts table's `headings` (`context`, `keys`, `action`), `rows` keyed by the stable row ids listed in [keyboard.md](keyboard.md), `note` for the gesture hint under the table, and `about` for the Komabox Reader section (`heading`, `versionLabel`, `license`, `docs`, `repository`). `versionLabel` is a template such as `"Version {version}"`. `labels.settings` covers the settings panel through three structural maps: `groups` keyed by `SettingGroup` (`"Layout"`, `"Auto scroll"`, `"Controls"`), `fields` keyed by the setting dot path (such as `"mode"` or `"autoScroll.speed"`), and `options` keyed by choice value (such as `"double"`). Omitted entries keep the English defaults.

```tsx
<Reader
  source={source}
  labels={{
    settings: {
      groups: { Layout: "Disposition" },
      fields: { mode: "Mode de lecture", offsetDoublePage: "Décaler les doubles pages" },
      options: { double: "Double page", single: "Page simple" },
    },
  }}
/>
```

### `ReaderSlots`

| Slot           | Type                                             | Rendered                                                                                                                                                                                |
| -------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `header`       | `ReactNode`                                      | Top chrome header overlay.                                                                                                                                                              |
| `toolbarExtra` | `ReactNode`                                      | Appended to the toolbar rail.                                                                                                                                                           |
| `comments`     | `ReactNode`                                      | Body of the comments panel (`M`). Omitting the slot hides the toolbar button and makes `M` inert.                                                                                       |
| `empty`        | `ReactNode`                                      | Replaces the "no pages" message.                                                                                                                                                        |
| `endCard`      | `(ctx: { chapter: ReaderChapter }) => ReactNode` | Replaces the built-in end-of-chapter card in paged modes when supplied. The card appears after the reader advances past the last spread and closes on back, close, or a chapter change. |

## DOM contract

The root is `.kx-reader` with `role="region"`, `aria-label={messages.readerRegion}`, and `aria-busy` while a chapter loads. Useful styling hooks:

- `data-theme="dark" | "light"`
- `data-mode="single" | "double" | "strip"`
- `data-direction="ltr" | "rtl"`
- `data-chrome="visible" | "hidden"`
- `data-progress="left" | "top" | "right" | "bottom" | "off"`
- `data-panel="settings" | "chapters" | "comments" | "shortcuts"` (the `"shortcuts"` panel renders the Help dialog)
- `data-fullscreen="true"` when this reader owns fullscreen (native or fallback)
- `data-fullscreen-fallback="true"` when fullscreen is simulated with a fixed
  viewport layer because the browser lacks `Element.requestFullscreen` (iPhone)
- `data-reduced-motion="true"` when the OS asks for reduced motion

While a paged turn slides, the outgoing spread carries `data-transition="out-next" | "out-prev"` until the animation settles. The incoming spread is the active one. During a drag, `.kx-paged` carries `data-drag="next" | "prev" | "edge"`; the current spread follows the `--kx-drag-current` CSS variable and the adjacent preview is marked `data-neighbor="prev" | "next"`.

CSS variables are documented in [theming.md](theming.md).

## Other exports

- `version`: package version string, injected from `package.json` at build time.
- `SETTINGS_VERSION`: persisted settings schema version (`1`).
- `Reader` is both the named and default export.
- `createKomaboxSource` is available from `komabox-reader/komabox`; see [adapters.md](adapters.md).

# Settings & persistence

The reader ships a complete settings model (`ReaderSettings`) covering layout, image sizing, auto-scroll, progress bar placement, and scroll behaviour. You can let the reader manage and persist settings automatically, supply host defaults, or take full control.

## Reading modes

### Single page (`mode: "single"`)

Displays one page per spread. Image sizing is controlled by `pagedImageSize`:

- `"fit-screen"` (default) — fits the entire page inside the reader viewport.
- `"fit-width"` — fills the available width and scrolls vertically when needed.
- `"original"` — displays the image at its intrinsic pixel size.

On desktop, `stretchSmallImages` scales smaller pages up to match the active fit mode (ignored when `pagedImageSize` is `"original"`).

### Double page (`mode: "double"`)

Pairs consecutive portrait pages into two-page spreads.

- **`offsetDoublePage`** (`G` key) shifts pairing by one page so page 1 stands alone (useful when page 1 is a cover).
- **Landscape detection** gives wide pages their own standalone spread instead of squeezing them beside another page. A page is treated as landscape when `page.landscape === true`, when `page.width > page.height`, or—if dimensions are omitted—when the loaded image's natural width exceeds its natural height.
- **`direction: "rtl"`** reverses spread order, arrow keys, tap zones, drag direction, and top/bottom progress bar mirroring.

### Long strip (`mode: "strip"`)

Stacks every page in one continuously scrolling vertical column. Pages outside the active viewport window keep a reserved aspect-ratio box so scrolling stays stable while only nearby images stay mounted.

- **`gap`** (`0..32` px) adds vertical spacing between pages.
- **`stripImageSize`**:
  - `"fit-width"` (default) — each page spans `stripWidth` (`10..100`%, in 5% steps; defaults to 70% on desktop and 100% on phone).
  - `"fit-height"` — each page box matches one full reader viewport height, with width derived from aspect ratio and capped by `stripWidth`.
  - `"original"` — uses the image's intrinsic size, capped to the strip.
- **`scrollStep`** (`unit`: `"percent"` or `"pixels"`) controls how far keyboard scrolling moves per press.
- **`scrollStyle`** (`"smooth"` or `"instant"`) applies to desktop single-press scrolling. Held keys, progress jumps, chapter changes, and reduced-motion environments always scroll instantly.

## Auto-scroll and auto page-turn

Pressing `P` or the toolbar play button toggles automatic advancement:

- **Paged modes (`single`, `double`)** advance to the next spread every `autoScroll.pageTurnInterval` seconds (`1..60`, default 10s desktop / 8s phone) and stop at the end of the chapter.
- **Long strip (`strip`)** supports two styles via `autoScroll.style`:
  - `"continuous"` — smoothly scrolls via `requestAnimationFrame` at `autoScroll.speed` px/s (`20..500`, default 120 desktop / 150 phone).
  - `"step"` — scrolls every `autoScroll.interval` seconds (`1..30`, default 4s) by either `autoScroll.scrollStepPercent` of the viewport (`stepUnit: "scroll"`) or one page height (`stepUnit: "page"`).

Hidden tabs never accumulate elapsed time or fire page turns while in the background, and switching chapters or loading an empty chapter disarms playback.

## Settings precedence

The reader resolves effective settings from four layers, highest priority first:

1. **Controlled `settings` prop** — overrides both stored values and defaults.
2. **Persisted storage** — read from `storage[storageKey]`, accepted when `version` is omitted or equals `SETTINGS_VERSION` (`1`).
3. **`defaultSettings` prop** — host defaults layered over device defaults without taking control.
4. **Device defaults** — `desktop` vs `phone`, detected on mount when `(pointer: coarse)` matches or `window.innerWidth < 640`.

### Host defaults with built-in persistence

Use `defaultSettings` when you want manga-friendly defaults (such as RTL reading order) while still letting readers customize and save their preferences in `localStorage`:

```tsx
<Reader
  source={source}
  initialChapterId="1"
  defaultSettings={{
    direction: "rtl",
    mode: "single",
    progressBar: "bottom",
  }}
/>
```

### Custom storage or no persistence

By default, uncontrolled settings persist to `window.localStorage` under `"komabox.reader.settings.v1"`.

- Change the key with `storageKey="my-app.reader.settings"` to isolate multiple apps on the same origin.
- Supply any synchronous `ReaderStorage` (`{ getItem, setItem }`) to store settings in `sessionStorage` or an in-memory map.
- Pass `storage={null}` to disable reading and writing persisted settings completely.

Storage errors (blocked cookies, private-browsing quota limits, corrupt JSON, or mismatched `version`) are caught internally and fall back to defaults without throwing.

### Controlled settings

Pass `settings` and `onSettingsChange` when your app or backend owns the settings object. While `settings` is provided, the reader stops writing to `storage`. Pair it with `storage={null}` so omitted fields do not merge with previously saved browser values:

```tsx
<Reader
  source={source}
  settings={userSettings}
  storage={null}
  onSettingsChange={(next) => saveToBackend(next)}
/>
```

`onSettingsChange` always emits a complete, normalized `ReaderSettings` object. See [Persist settings server-side](recipes.md#persist-settings-server-side) for a complete debounced example, and [API reference — Settings](api.md#settings) for every field's range and default.

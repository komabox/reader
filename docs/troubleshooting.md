# Troubleshooting

Common integration issues and how to fix them.

## The reader renders with zero height or is invisible

`.kx-reader` fills its parent (`height: 100%`). If the parent container has `height: auto` (the CSS default), the reader collapses to 0 px.

Give the wrapper an explicit height—for example `height: "100dvh"`, `height: "600px"`, or a flex/grid container with a bounded height:

```tsx
<div style={{ height: "100dvh" }}>
  <Reader source={source} initialChapterId="1" />
</div>
```

Also make sure you imported the package stylesheet once:

```ts
import "komabox-reader/styles.css";
```

## Cross-origin images fail to load (CORS)

Without `fetchPage`, the reader loads page bytes via `fetch(url, { signal })` and turns the response `Blob` into an object URL. That means cross-origin image servers must send `Access-Control-Allow-Origin` headers allowing your app's origin.

If your image host requires cookies, bearer tokens, or a proxy endpoint:

1. Implement `fetchPage(url, { signal })` on your `ReaderSource` and return a `Blob`.
2. Pass `credentials: "include"` or `Authorization` headers inside `fetchPage`, or route requests through a same-origin proxy.

See [Adapters — Authenticated API](adapters.md#authenticated-api).

## Pages show "taking too long" (stalled) or fail offline

Each mounted page starts a stall watchdog (`watchdogMs`, default `10000` ms).

- **Slow streams / large images:** increase `watchdogMs` on `<Reader>` if pages legitimately take longer than 10 seconds to transfer.
- **Background tabs:** the watchdog automatically pauses while `document.hidden` is true, so switching tabs does not mark pages as stalled.
- **Offline failures:** if a page fails while the browser is offline, the reader reports it as stalled and automatically retries failed/stalled pages with cache-busted URLs (`?retry=N`) when the browser comes back online.
- **Manual retry:** clicking a page's retry button also appends `?retry=N` (or `&retry=N`), preserving existing query parameters and hash fragments. Make sure your server or `fetchPage` tolerates this query parameter.

## Chapter stays in transfer / placeholder mode

When `loadChapter` returns `ready: false`, the reader shows the transfer progress banner and polls `refreshChapter` every `pollIntervalMs` (default `2500` ms).

Check that:

1. Your `ReaderSource` implements `refreshChapter` (not only `loadChapter`).
2. `refreshChapter` eventually returns `ready: true` (or omits `ready`) along with the chapter's `pages`.
3. Both `loadChapter` and `refreshChapter` forward `signal` so chapter switches cancel stale polls.

When `ready` flips to `true`, the reader resets to page 0 if `page` is uncontrolled.

## Inline CSS variables are not overridden by my stylesheet

Layout variables (`--kx-gap`, `--kx-strip-width`, `--kx-page-aspect`, `--kx-bar-size`, `--kx-chrome-size`, `--kx-zoom`, `--kx-natural-width`) are written inline onto `.kx-reader` by the component, so a class selector in CSS loses to them.

- Change layout values through `settings` / `defaultSettings` (`gap`, `stripWidth`).
- Override `--kx-bar-size` or `--kx-chrome-size` through the `style` prop on `<Reader>`, which is merged last and wins over computed inline variables:

```tsx
<Reader source={source} style={{ "--kx-chrome-size": "64px" } as React.CSSProperties} />
```

Colour, radius, and typography tokens (`--kx-bg`, `--kx-fg`, `--kx-accent`, `--kx-panel`, etc.) are defined in CSS and can be overridden with a scoped class imported after `komabox-reader/styles.css`. See [Theming](theming.md).

## Persisted settings still appear when using controlled `settings`

Supplying `settings` disables **writing** to storage, but any field omitted from a partial `settings` object still falls back through persisted storage and defaults.

Pass `storage={null}` alongside `settings` if persisted browser values should be ignored completely:

```tsx
<Reader source={source} settings={settings} storage={null} onSettingsChange={setSettings} />
```

## SSR / Next.js hydration warnings or `window is not defined`

- Wrap `<Reader>` in a `"use client"` component and construct your `ReaderSource` on the client. See [Recipes — Next.js `use client`](recipes.md#nextjs-use-client).
- Avoid computing `theme` from `window.matchMedia` during the initial render if SSR output must match the first client paint; instead start with a stable theme (or server cookie) and update after mount.
- The library itself guards `window`, `document`, `screen`, and `localStorage` so importing `Reader` during SSR is safe.

## Fullscreen or orientation lock behaves differently on iPhone

iPhone WebKit (Safari and every iOS browser) does not implement `Element.requestFullscreen` for arbitrary elements or `screen.orientation.lock`:

- **Fullscreen:** `<Reader>` automatically falls back to a fixed viewport layer (`data-fullscreen-fallback="true"`). Ensure no ancestor has `transform`, `filter`, or `perspective` applied, which creates a new containing block for `position: fixed`.
- **Orientation lock:** the **Lock rotation** setting is hidden automatically when `screen.orientation.lock` is absent. On browsers that expose it but reject the request (for example, desktop browsers or disallowed frames), the rejection reason is displayed inline in the settings panel.

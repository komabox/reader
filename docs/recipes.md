# Recipes

Short, complete patterns for common host integrations. Each one uses only the public API.

## Wire the reader to my router

Keep the chapter in the URL and let `chapterId` control the reader. `onChapterRequest` is where navigation happens, so the same handler covers the toolbar, end card, chapter panel, and `[`/`]` keys.

```tsx
import { Reader } from "komabox-reader";
import type { ReaderSource } from "komabox-reader";
import "komabox-reader/styles.css";
import { useNavigate, useParams } from "react-router-dom";

export function MangaRoute({ source }: { source: ReaderSource }) {
  const { chapterId = "1" } = useParams();
  const navigate = useNavigate();

  return (
    <div style={{ height: "100dvh" }}>
      <Reader
        source={source}
        chapterId={chapterId}
        onChapterRequest={(ref) => navigate(`/manga/123/chapter/${ref.id}`)}
        onPageChange={(page) => {
          // Replace so page turns do not flood the history stack.
          window.history.replaceState(null, "", `?page=${page + 1}`);
        }}
      />
    </div>
  );
}
```

For Next.js, `useParams` and `useRouter` come from `next/navigation`, and the component still needs `"use client"` (see the last recipe). If you also control `page`, track it in the URL and pass `page={pageFromUrl}`; otherwise let the reader own it.

## Persist settings server-side

Pass `settings` to take control; the reader stops writing `localStorage`. Pass `storage={null}` too when the server is the only source of truth, so omitted fields do not inherit previously persisted values. `onSettingsChange` always returns the complete normalized object, which is exactly what you should store.

```tsx
import { Reader } from "komabox-reader";
import type { ReaderSettings, ReaderSource } from "komabox-reader";
import { useEffect, useRef, useState } from "react";

export function ServerSettingsReader({ source }: { source: ReaderSource }) {
  const [settings, setSettings] = useState<Partial<ReaderSettings> | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void fetch("/api/reader/settings")
      .then((response) => (response.ok ? response.json() : null))
      .then((saved: Partial<ReaderSettings> | null) => {
        if (active) setSettings(saved ?? {});
      });
    return () => {
      active = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  if (settings === null) return <p>Loading settings…</p>;

  const handleChange = (next: ReaderSettings) => {
    setSettings(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void fetch("/api/reader/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
    }, 500);
  };

  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} settings={settings} storage={null} onSettingsChange={handleChange} />
    </div>
  );
}
```

An empty object is valid here: the reader fills every missing field from device defaults and normalizes out-of-range values. To ship host defaults without taking control, use `defaultSettings={{ direction: "rtl" }}` instead and leave `settings` unset.

## Custom page placeholders

There is no need to render fake pages. Use the copy and state channels the reader already provides.

**Empty chapter.** Replace the built-in message with any node:

```tsx
<Reader
  source={source}
  slots={{
    empty: (
      <div style={{ padding: 24, textAlign: "center" }}>
        <h2>Nothing here yet</h2>
        <p>The scan team has not uploaded this chapter.</p>
      </div>
    ),
  }}
/>
```

**Page load states.** Every page has loading, loaded, error, and stalled states. Customize their copy through `messages`; the reader still owns retries, the watchdog, and cache-busted URLs:

```tsx
<Reader
  source={source}
  messages={{
    loadingPage: "Loading page {page}…",
    pageFailed: "Page {page} failed to load",
    pageStalled: "Page {page} is slow",
    retry: "Try again",
    emptyChapter: "No pages in this chapter",
  }}
/>
```

**Transfer placeholders.** Return `ready: false` with a `transfer` object. The built-in banner shows progress and the reader polls `refreshChapter`; there is currently no transfer slot to replace.

```ts
return {
  id,
  pages: [],
  ready: false,
  transfer: { state: "downloading", progress: 0.31, speedBps: 2_000_000, peers: 4 },
};
```

**Other slots.** `slots.header`, `slots.toolbarExtra`, and `slots.comments` render host UI inside the reader chrome. The comments slot is also the feature switch: without it, the toolbar comments button is hidden, <kbd>M</kbd> does nothing, and the shortcut sheet omits the comments row. In paged modes, `slots.endCard` replaces the built-in end-of-chapter card, which appears after the reader advances past the last spread:

```tsx
<Reader
  source={source}
  slots={{
    endCard: ({ chapter }) => (
      <div className="my-end-card">
        <p>Finished {chapter.name}</p>
        <a href="/library">Back to library</a>
      </div>
    ),
  }}
/>
```

## Next.js `use client`

The package entry carries a `"use client"` banner, but your wrapper still needs to be a client component because it passes callbacks and a source object. Keep the server page thin.

```tsx
// app/read/[chapterId]/ReaderClient.tsx
"use client";

import { Reader } from "komabox-reader";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { createSource } from "@/lib/source"; // a client-safe module

export function ReaderClient({ chapterId }: { chapterId: string }) {
  const router = useRouter();
  const source = useMemo(() => createSource(), []);

  return (
    <div style={{ height: "100dvh" }}>
      <Reader
        source={source}
        chapterId={chapterId}
        onChapterRequest={(ref) => router.push(`/read/${ref.id}`)}
      />
    </div>
  );
}
```

```tsx
// app/read/[chapterId]/page.tsx
import { ReaderClient } from "./ReaderClient";

export default async function Page({ params }: { params: Promise<{ chapterId: string }> }) {
  const { chapterId } = await params;
  return <ReaderClient chapterId={chapterId} />;
}
```

Import the stylesheet once, in `app/layout.tsx` (App Router) or `pages/_app.tsx` (Pages Router):

```ts
import "komabox-reader/styles.css";
```

If a source needs `window` during construction, build it inside an effect or import the wrapper with `dynamic(() => import("./ReaderClient"), { ssr: false })`. The reader itself guards browser globals, so simple sources need no special handling.

## Save and resume reading progress

`onPageChange` receives the 0-based reading page index and the active `ReaderChapter`. It does not fire for the initial page, so you can debounce writes directly and pass the saved index back via `initialPage` when opening the chapter again.

```tsx
import { Reader } from "komabox-reader";
import type { ReaderChapter, ReaderSource } from "komabox-reader";
import { useEffect, useRef } from "react";

export function ResumableReader({
  source,
  chapterId,
  savedPage,
}: {
  source: ReaderSource;
  chapterId: string;
  savedPage: number;
}) {
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handlePageChange = (page: number, chapter: ReaderChapter) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void fetch(`/api/progress/${encodeURIComponent(chapter.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, total: chapter.pages.length }),
      });
    }, 400);
  };

  return (
    <div style={{ height: "100dvh" }}>
      <Reader
        source={source}
        chapterId={chapterId}
        initialPage={savedPage}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
```

In double-page mode, `page` is the reading-order first page of the spread; in long-strip mode, it is the topmost visible page. When `initialPage` exceeds the chapter's length, the reader clamps it safely.

## Sync theme with the OS preference

`Reader` accepts `"dark"` or `"light"` rather than `"system"`, so hydration stays predictable during SSR. Start with a stable default and subscribe to `prefers-color-scheme` after mount:

```tsx
import { Reader } from "komabox-reader";
import type { ReaderSource } from "komabox-reader";
import { useEffect, useState } from "react";

export function SystemThemedReader({ source }: { source: ReaderSource }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const sync = () => setTheme(query.matches ? "light" : "dark");
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  return (
    <div style={{ height: "100dvh" }}>
      <Reader source={source} initialChapterId="1" theme={theme} />
    </div>
  );
}
```

If your host app already manages a theme context (or persists theme in a cookie), pass that value directly into `theme`.

## Host chrome, rail actions, and comments

Add navigation links (`homeHref`/`bookHref`), router callbacks (`onHome`/`onBook`), a custom header, extra toolbar buttons, and a comments drawer without modifying the reader's internal chrome:

```tsx
import { Reader } from "komabox-reader";
import type { ReaderSource } from "komabox-reader";
import { useNavigate } from "react-router-dom";

export function IntegratedReader({
  source,
  bookId,
  chapterId,
}: {
  source: ReaderSource;
  bookId: string;
  chapterId: string;
}) {
  const navigate = useNavigate();

  return (
    <div style={{ height: "100dvh" }}>
      <Reader
        source={source}
        chapterId={chapterId}
        homeHref="/"
        onHome={(event) => {
          event.preventDefault();
          navigate("/");
        }}
        bookHref={`/books/${bookId}`}
        onBook={(event) => {
          event.preventDefault();
          navigate(`/books/${bookId}`);
        }}
        onChapterRequest={(ref) => navigate(`/books/${bookId}/chapters/${ref.id}`)}
        slots={{
          header: <div style={{ padding: "0 1rem", fontWeight: 600 }}>My Manga App</div>,
          toolbarExtra: (
            <button type="button" className="kx-icon-button" aria-label="Bookmark chapter">
              ★
            </button>
          ),
          comments: <ChapterComments chapterId={chapterId} />,
        }}
      />
    </div>
  );
}
```

Supplying both `homeHref` and `onHome` renders a real `<a>` link (preserving middle-click and copy-link behaviour) while letting your SPA router intercept plain clicks with `event.preventDefault()`.

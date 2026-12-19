# Localization & copy

Every user-visible string in `komabox-reader` is overridable without forking the package. Copy is split into two additive props so hosts only need to override what they care about:

1. **`messages`** (`Partial<ReaderMessages>`) — chrome controls, status banners, page load/error/stalled states, chapter search/sort, accessibility labels, and live-region announcements.
2. **`labels`** (`ReaderLabels`) — structured copy for the **Settings** panel (`labels.settings`) and the **Help** dialog (`labels.shortcuts`).

Any omitted key falls back to its English default.

## Template variables

Several `messages` entries and `labels.shortcuts.about.versionLabel` support `{name}` interpolation:

| Key                                   | Variables            | Default                            |
| ------------------------------------- | -------------------- | ---------------------------------- |
| `messages.pageOf`                     | `{page}`, `{total}`  | `"Page {page} of {total}"`         |
| `messages.loadingPage`                | `{page}`             | `"Loading page {page}"`            |
| `messages.pageFailed`                 | `{page}`             | `"Page {page} couldn't load"`      |
| `messages.pageStalled`                | `{page}`             | `"Page {page} is taking too long"` |
| `messages.jumpToPage`                 | `{page}`             | `"Jump to page {page}"`            |
| `messages.chapterNumber`              | `{number}`           | `"Chapter {number}"`               |
| `messages.chapterLabel`               | `{number}`, `{name}` | `"Ch. {number}: {name}"`           |
| `labels.shortcuts.about.versionLabel` | `{version}`          | `"Version {version}"`              |

All page numbers in templates are 1-based. See [API reference — `ReaderMessages`](api.md#readermessages) for the full list of message keys.

## Settings panel labels (`labels.settings`)

`labels.settings` overrides the settings panel through three maps:

- **`groups`** — section headings: `"Layout"`, `"Auto scroll"`, `"Controls"`.
- **`fields`** — setting dot paths:
  - Layout: `"mode"`, `"gap"`, `"direction"`, `"offsetDoublePage"`, `"pageTurnAnimation"`, `"pagedImageSize"`, `"stripImageSize"`, `"stripWidth"`, `"stretchSmallImages"`
  - Auto scroll: `"autoScroll.style"`, `"autoScroll.speed"`, `"autoScroll.stepUnit"`, `"autoScroll.scrollStepPercent"`, `"autoScroll.interval"`, `"autoScroll.pageTurnInterval"`
  - Controls: `"lockRotation"`, `"progressBar"`, `"scrollStep.unit"`, `"scrollStep.percent"`, `"scrollStep.pixels"`, `"scrollStyle"`
- **`options`** — choice values:
  - Reading mode: `"single"`, `"double"`, `"strip"`
  - Page order: `"ltr"`, `"rtl"`
  - Image size: `"fit-screen"`, `"fit-width"`, `"fit-height"`, `"original"`
  - Auto scroll: `"continuous"`, `"step"`, `"scroll"`, `"page"`
  - Progress bar: `"left"`, `"top"`, `"right"`, `"bottom"`, `"off"`
  - Scroll step & style: `"percent"`, `"pixels"`, `"smooth"`, `"instant"`

For icon-only segments (such as the progress bar position buttons), the overridden `options` string remains the button's accessible name.

## Help dialog labels (`labels.shortcuts`)

`labels.shortcuts` covers:

- **`headings`** — `{ context, keys, action }`
- **`rows`** — keyed by stable row IDs (see [Keyboard shortcuts](keyboard.md#overriding-the-help-dialog-copy))
- **`note`** — the middle-double-tap gesture hint below the table
- **`about`** — `{ heading, versionLabel, license, docs, repository }`

The Help dialog's title, shortcuts section heading, and close button label come from `messages.help`, `messages.shortcuts`, and `messages.close`.

## Complete example

```tsx
import { Reader } from "komabox-reader";
import type { ReaderLabels, ReaderMessages, ReaderSource } from "komabox-reader";
import "komabox-reader/styles.css";

const jaMessages: Partial<ReaderMessages> = {
  readerRegion: "マンガリーダー",
  pageOf: "{page} / {total} ページ",
  loading: "チャプターを読み込み中…",
  loadingPage: "{page} ページを読み込み中",
  pageFailed: "{page} ページを読み込めませんでした",
  pageStalled: "{page} ページの読み込みに時間がかかっています",
  retry: "再試行",
  prevPage: "前のページ",
  nextPage: "次のページ",
  prevChapter: "前のチャプター",
  nextChapter: "次のチャプター",
  prevChapterShort: "前へ",
  nextChapterShort: "次へ",
  settings: "設定",
  chapters: "チャプター",
  comments: "コメント",
  searchChapters: "チャプターを検索",
  sortNewest: "新しい順",
  sortOldest: "古い順",
  noChaptersMatch: "一致するチャプターがありません。",
  home: "ホーム",
  book: "作品詳細",
  fullscreen: "全画面表示",
  exitFullscreen: "全画面を終了",
  close: "閉じる",
  endOfChapter: "チャプターの終わり",
  chapterNumber: "第 {number} 話",
  chapterLabel: "第 {number} 話: {name}",
  transferInProgress: "ダウンロード中",
  play: "自動送り開始",
  pause: "一時停止",
  retryConnection: "再接続",
  rotationLockFailed: "画面の向きを固定できませんでした",
  help: "ヘルプ",
  shortcuts: "キーボードショートカット",
  jumpToPage: "{page} ページへ移動",
  emptyChapter: "このチャプターにはページがありません",
};

const jaLabels: ReaderLabels = {
  settings: {
    groups: {
      Layout: "レイアウト",
      "Auto scroll": "自動スクロール",
      Controls: "操作",
    },
    fields: {
      mode: "表示モード",
      direction: "ページ送り方向",
      offsetDoublePage: "見開きオフセット",
      stripWidth: "表示幅",
      progressBar: "プログレスバーの位置",
    },
    options: {
      single: "単ページ",
      double: "見開き",
      strip: "縦読み",
      ltr: "左から右",
      rtl: "右から左",
      off: "非表示",
    },
  },
  shortcuts: {
    headings: { context: "場面", keys: "キー", action: "動作" },
    rows: {
      "paged-turn": { context: "ページ", action: "前・次のページ" },
      "open-settings": { context: "共通", action: "設定を開く" },
      "close-panel": { context: "共通", action: "パネルを閉じる" },
    },
    note: "ページ中央をダブルタップすると操作バーの表示を切り替えられます。",
    about: {
      heading: "Komabox Reader",
      versionLabel: "バージョン {version}",
      docs: "ドキュメント",
    },
  },
};

export function LocalizedReader({ source }: { source: ReaderSource }) {
  return (
    <div style={{ height: "100dvh" }}>
      <Reader
        source={source}
        initialChapterId="1"
        defaultSettings={{ direction: "rtl" }}
        messages={jaMessages}
        labels={jaLabels}
      />
    </div>
  );
}
```

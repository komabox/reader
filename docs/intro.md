# Introduction

`komabox-reader` is a React 19 manga reader that stays out of your data layer. It renders the reading surface while your app supplies chapters and page bytes through a small `ReaderSource` interface.

## What the reader owns

- Paged single, double, and landscape spreads (with automatic landscape detection and optional first-page offset)
- Continuous long-strip reading with width, fit, and gap controls
- RTL progression, tap zones, finger-following drags, swipes, and keyboard shortcuts
- Auto-scroll and auto page-turn that pause when the tab is hidden
- Settings persistence, progress scrubbing, chapter navigation, and end-of-chapter cards
- Accessible load, error, stalled, offline, and empty states with focus trapping and live announcements

## What your app owns

- The chapter list, reading order, and chapter metadata
- Page bytes, authentication, and caching or storage policy
- Routing, library UI, and any host chrome around the reader

The package is ESM-only, ships one scoped stylesheet (`.kx-reader` and `--kx-*` tokens), and has no runtime dependencies beyond React 19. Optional UI panels and the long-strip layout are code-split and lazy-loaded on first use.

## Requirements

- React 19 and React DOM 19
- A container with an explicit height (the reader fills `height: 100%`)
- A `ReaderSource` implementation

## Browser support

Targets evergreen Chrome, Edge, Firefox, and Safari, plus iOS Safari 16 and newer. Fullscreen and screen-orientation lock are feature-detected; on iPhone WebKit where `Element.requestFullscreen` is unavailable, the reader falls back to a viewport-filling fixed layer.

## See it working

- Try the [live demo](https://komabox.github.io/reader/demo) running the same published package with locally generated pages.
- Explore the [basic example](https://github.com/komabox/reader/tree/main/examples/basic) for a controlled host with chapter and settings state.

Next: [Quickstart](quickstart.md).

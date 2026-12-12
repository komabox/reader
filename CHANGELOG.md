# @erid3/komabox-reader

## 0.1.0

### Minor Changes

- Initial release.

  `@erid3/komabox-reader` is a React 19 manga reader that renders paged and long-strip
  layouts from a host-supplied `ReaderSource`. It covers single, double and continuous
  strip reading, left-to-right and right-to-left progression, offset double pages,
  swipe/tap/keyboard navigation, fit-screen, fit-width and original image sizing, the
  long-strip width and gap controls, stretch-small-images, auto-scroll and auto page turn,
  progress-bar scrubbing, an end-of-chapter card, chapter lists, fullscreen and rotation
  lock.

  Settings are persisted per device class, driven by a schema that hides controls the
  current mode or platform cannot use, and every tunable is exposed as a scoped `--kx-*`
  custom property. Accessibility includes a keyboard-complete shortcut sheet, focus-trapped
  dialogs, live page announcements, localized copy overridable through `messages`, and
  `prefers-reduced-motion` support. Pages report loading, loaded, error and stalled states
  with cache-busted retries and a watchdog that pauses in hidden tabs.

  The optional `@erid3/komabox-reader/komabox` entry ships an adapter for the Komabox
  `/api/v1/stream` endpoints, including placeholder polling through `refreshChapter`.

  Peer dependencies only: `react >= 19` and `react-dom >= 19`. No runtime dependencies.

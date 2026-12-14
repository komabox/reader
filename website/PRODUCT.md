# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

React developers who already have a manga or comic library, an API, or a stream of page
bytes. They are evaluating a reader they can embed in an existing app without adopting a
new data layer.

## Product Purpose

`@erid3/komabox-reader` provides the reading surface: paged and long-strip layouts, RTL
progression, gestures, keyboard navigation, settings, progress, chapter navigation, and
accessible load/error states. Success is a developer trying the real reader, believing it
handles the hard interaction work, and continuing to the quickstart.

## Positioning

The host keeps ownership of chapters, authentication, storage, and page bytes. The package
owns the reading experience behind a small `ReaderSource` contract. It ships no content
service and no data layer.

## Operating Context

Developers evaluate the homepage in a browser, often while comparing it with other reader
libraries. They need to see the real component working, understand the integration cost
quickly, and find install and API guidance without reading a marketing story.

## Capabilities and Constraints

- React 19, ESM-only, one scoped stylesheet, no runtime dependencies beyond React.
- Paged single/double/landscape spreads and continuous long-strip layouts.
- RTL, tap zones, swipes, keyboard shortcuts, settings, progress, chapter lists, and
  end-of-chapter cards.
- The demo must run offline with generated pages and no credentials.
- The site is a consumer of the built package, not part of the published package.
- Do not change `examples/basic` behavior.

## Brand Commitments

- The reader's green accent (`#19a66f`) and the `.kx-` / `--kx-*` public styling hooks.
- The reader copy is overridable; the site should not imply otherwise.
- The package is MIT licensed and described as an independent reader surface.

## Evidence on Hand

- Working `Reader` implementation in `src/`.
- Runnable consumer in `examples/basic`.
- Existing reference docs in `docs/`.
- Generated SVG fixtures in the website demo; they are illustrative, not real manga.

## Product Principles

1. Demonstrate the reading surface before explaining it.
2. Keep the host's ownership boundary obvious.
3. Make the integration cost legible in one screen.
4. Prefer real component behavior over screenshots or claims.
5. Keep the evaluation path fast and keyboard accessible.

## Accessibility & Inclusion

The reader already provides labelled regions, focus trapping, live announcements, and
reduced-motion handling. The homepage must preserve keyboard access, visible focus, and
readable contrast in both site themes.

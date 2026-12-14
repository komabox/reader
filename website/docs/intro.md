---
sidebar_position: 1
title: Introduction
---

# Introduction

`@erid3/komabox-reader` is a React 19 manga reader that stays out of your data layer.
It renders the reading surface while your app supplies chapters and page bytes through a
small `ReaderSource` interface.

## What the reader owns

- Paged single, double, and landscape spreads
- Continuous long-strip reading with width and gap controls
- RTL progression, tap zones, swipes, and keyboard shortcuts
- Settings, progress, chapter navigation, and end-of-chapter cards
- Accessible load, error, stalled, and empty states

## What your app owns

- The chapter list and chapter metadata
- Page bytes, authentication, and storage policy
- The route, the library UI, and any host chrome around the reader

The package ships one scoped stylesheet and no runtime dependencies beyond React 19.
Every visual token is a `--kx-*` custom property.

## Requirements

- React 19 and React DOM 19
- A container with an explicit height
- A `ReaderSource` implementation

## See it working

The [live demo](./demo) uses the same package you install, with locally generated pages.
The [basic example](https://github.com/komabox/reader/tree/main/examples/basic) shows
a controlled host with chapter and settings state.

Next: [Quickstart](./quickstart.md).

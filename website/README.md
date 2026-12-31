# komabox-reader website

Docusaurus 3.10 homepage, live demo, and documentation site for `komabox-reader`.
Documentation pages are sourced directly from `../docs/`. The `/read` page is a
free online CBZ reader: visitors drop a local `.cbz` archive or image folder into
the browser and read it; nothing is uploaded. It is hosted at
https://komabox.github.io/reader/read.

```bash
# Run from the repository root.
pnpm website:dev        # build the library, then start Docusaurus
pnpm website:typecheck
pnpm website:build      # build the library, then the site
pnpm website:serve
```

The site consumes the built `dist/` output through `workspace:*`. Rebuild and
restart after changing the library source.

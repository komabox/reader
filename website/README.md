# komabox-reader website

Docusaurus 3.10 homepage, live demo, and documentation site for `komabox-reader`.
Documentation pages are sourced directly from `../docs/`.

```bash
# Run from the repository root.
pnpm website:dev        # build the library, then start Docusaurus
pnpm website:typecheck
pnpm website:build      # build the library, then the site
pnpm website:serve
```

The site consumes the built `dist/` output through `workspace:*`. Rebuild and
restart after changing the library source.

The homepage display face is Bricolage Grotesque, self-hosted from
`src/fonts/`. Its SIL OFL 1.1 license ships at `static/fonts/OFL.txt`.

# AGENTS.md

Guidance for agents working in **komabox-reader**, a headless-friendly
React 19 manga reader. It ships paged and long-strip layouts, RTL progression,
auto-scroll, gestures, keyboard navigation, settings, progress, chapter
navigation, and accessible load/error states behind a small `ReaderSource`
interface. The package is an ESM-only library with no runtime dependencies
beyond React; the host supplies chapters and page bytes.

## Toolchain

- **pnpm only**, pinned to `pnpm@10.15.0` (`packageManager`). Never use npm/yarn,
  and never produce a `package-lock.json`.
- **Node >= 22.18** (see `engines`; Oxlint's TypeScript config needs it).
- TypeScript strict mode with `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `verbatimModuleSyntax` (use `import type` for
  type-only imports).
- Oxlint with `@cloudflare/oxlint-config` for linting, including type-aware
  rules and TypeScript compiler diagnostics. Oxfmt for formatting: 2-space
  indent, double quotes, semicolons, 100-column lines.

## Commands

```bash
pnpm install --frozen-lockfile   # install
pnpm typecheck                   # tsc --noEmit
pnpm lint                        # oxlint .
pnpm format                      # oxfmt
pnpm format:check                # oxfmt --check
pnpm test                        # vitest run
pnpm test --coverage             # what CI runs
pnpm test:watch                  # watch mode
pnpm build                       # vite build + d.ts emit + guards
pnpm pack:check                  # build + npm pack --dry-run
pnpm exec publint                # package export check
pnpm exec attw --pack .          # published types check
pnpm website:dev                 # build library, then start Docusaurus
pnpm website:build               # build library, then the site
pnpm website:typecheck           # build library, then tsc --noEmit for the site
pnpm website:serve               # serve the built site
```

The example consumer builds against the built package via `workspace:*`.
`pnpm dev` at the repo root serves it from `src/` with hot reload through
`vite.dev.config.ts`; the example's own dev/build/test resolve the built package:

```bash
pnpm dev                         # example + library source, hot reload
pnpm build
pnpm --dir examples/basic dev    # example served from dist/
pnpm --dir examples/basic build
pnpm --dir examples/basic test
```

## Verification before claiming done

Run the CI-equivalent sequence, in this order, and report actual output:

```bash
pnpm build
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test --coverage
pnpm exec publint
pnpm exec attw --pack .
pnpm --dir examples/basic build
pnpm --dir examples/basic test
pnpm --dir website typecheck
pnpm --dir website build
```

`pnpm build` runs first because the website imports the package through its
`dist/` exports and oxlint type-checks those imports; linting a fresh checkout
without `dist/` fails to resolve the package.

`pnpm build` also runs `scripts/check-version.mjs` and
`scripts/check-closure.mjs`, so it can fail on version drift or the bundle
budget even when compilation succeeds. Lint and formatting must pass with no
errors.

Do not run build/test commands unless the task requires verifying changes, and
do not start dev servers without checking whether a port is already in use.

## Architecture map

| Path                                    | Responsibility                                                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                          | Public entry; exports `Reader`, types, `version`.                                                                |
| `src/types.ts`, `src/settings/types.ts` | Frozen public types and settings model.                                                                          |
| `src/reader/`                           | Reader shell: chapter loading, abortable load state, placeholder polling, lazy panels, focus/trap orchestration. |
| `src/pages/`                            | `PagedView`, `StripView`, `PageImage` states, blob cache, cache busting.                                         |
| `src/layout/`                           | Pure math: spreads, progress, CSS vars. Prefer pure, unit-tested functions here.                                 |
| `src/navigation/`                       | Keyboard/tap/swipe resolution and hooks.                                                                         |
| `src/settings/`                         | Defaults, normalization, device detection, storage precedence, schema version.                                   |
| `src/chrome/`, `src/controls/`          | Chrome, progress bar, toolbar rail, chapter selector, settings/chapter/shortcuts panels, end card, icons.        |
| `src/auto/`                             | Auto-scroll and auto page-turn logic and hooks.                                                                  |
| `src/util/`                             | Accessibility, focus trap, fullscreen, orientation lock, reduced motion, i18n.                                   |
| `src/komabox/`                          | Komabox streaming adapter exposed as `komabox-reader/komabox`.                                                   |
| `src/styles/`                           | Scoped CSS, imported through `src/styles.css`.                                                                   |
| `examples/basic/`                       | Runnable third-party consumer and its tests.                                                                     |
| `website/`                              | Docusaurus 3.10 homepage, live demo, and docs site; renders `docs/` directly and consumes the built package.     |
| `vite.dev.config.ts`                    | Root `pnpm dev`: serves `examples/basic` against `src/` with aliases and the version define.                     |
| `docs/`                                 | Single source of truth for documentation (intro, quickstart, guides, API, keyboard, troubleshooting).            |

`docs/api.md` is the reference for the full prop/type/settings surface and the
DOM contract. `README.md` covers install, quickstart, and the `ReaderSource`
contract.

The Docusaurus site in `website/` is a consumer, not part of the published
package. It resolves `komabox-reader` through `workspace:*` and the built
`dist/` output.

## Non-negotiable invariants

- **Bundle budget:** the entry plus all statically imported chunks must stay
  under **47,500 B** (`scripts/check-closure.mjs`). Optional UI (`ProgressBar`,
  `SettingsPanel`, `ChapterPanel`, `ShortcutsSheet`, `ToolbarRail`,
  `ChapterSelector`, `EndCard`) and the long-strip layout (`StripView`) must stay
  behind `lazy(() => import(...))` in `src/reader/Reader.tsx`. The comments panel
  is the inline slot-driven exception. Adding a static import from the entry can
  break the budget.
- **ESM-only:** no CommonJS output. Do not add `require`-based entrypoints.
  Source-relative imports stay extensionless; `scripts/fix-dts-imports.mjs`
  adds `.js` to emitted declarations. Config files (`vite.config.ts`,
  `vite.dev.config.ts`, `vitest.config.ts`) are the exception: import local
  config helpers with an explicit `.ts` extension for Vite's native loader
  (`allowImportingTsExtensions` is enabled).
- **Banners:** every JS output starts with `"use client";` followed by the
  SPDX/license banner. This is configured in `vite.config.ts`; do not reorder or
  strip it.
- **Version:** `version` is injected from `package.json` through the Vite
  `__KOMABOX_VERSION__` define (mirrored in `vitest.config.ts`). Never hardcode
  a version; bump `package.json` by hand before publishing.
- **Dependencies:** React and React DOM are peer dependencies and build
  externals. Do not add runtime dependencies; new dev dependencies need a
  clear justification.
- **Styling:** use `kx-` class names and `--kx-*` custom properties. All CSS
  lives under `src/styles/` and is imported by `src/styles.css` (single scoped
  stylesheet). Avoid global selectors and unscoped resets. Keep selectors and
  `data-*` hooks aligned with the DOM contract in `docs/api.md`.
- **Indexing contract:** `Spread.pages` are 0-based; `data-page` and displayed
  page numbers are 1-based. Keep this distinction explicit in tests.
- **Settings precedence:** controlled `settings` > persisted storage >
  `defaultSettings` > device defaults. Supplying `settings` disables
  persistence. Bump `SETTINGS_VERSION` when the stored shape changes, and treat
  a missing version as partial input.
- **Accessibility:** preserve focus trapping in panels, live-region
  announcements, reduced-motion behavior, and screen-reader labels. Existing
  `*.a11y.test.tsx` and focus-trap tests guard this.
- **Public API:** changes to exports, props, `ReaderSource`, settings, or the
  DOM contract are breaking unless additive. Update `docs/` for behavior
  changes.

## Testing conventions

- Tests are colocated as `*.test.ts` / `*.test.tsx` next to the code and use
  Vitest + Testing Library in jsdom (`globals: true`).
- `src/test/setup.ts` mocks `IntersectionObserver`, `ResizeObserver`,
  `matchMedia`, and object URLs. Reuse those mocks rather than inventing global
  shims. `src/test/readerFixtures.ts` holds shared Reader helpers such as
  `makeChapter`, `makeSource`, `mockRect`, `tap`, and
  `TestIntersectionObserver`. `src/test/**` is excluded from build and coverage;
  keep shared fixtures there, not in `*.test.*` files.
- Reader integration coverage is split by concern: `Reader.test.tsx` for
  loading/error lifecycle, plus `Reader.settings.test.tsx`,
  `Reader.progress.test.tsx`, `Reader.auto.test.tsx`,
  `Reader.chapters.test.tsx`, `Reader.navigation.test.tsx`,
  `Reader.panels.test.tsx`, and `Reader.strip.test.tsx`. Add new cases to the
  matching file instead of growing one suite.
- Favor pure-function tests for `layout/`, `navigation/`, and `settings/`;
  use component tests for rendering, panels, and navigation integration.
- Assert behavior and the public contract, not implementation details. Do not
  read CSS source text with `readFileSync`, assert exact SVG paths, private
  class names, generated ids, or invisible nonce characters. Visual/layout
  rules belong in a browser or visual test, not jsdom.
- Wrap imperative UI updates in `act`. Direct `.focus()` calls on stateful
  components and promise-driven page loads must be wrapped or flushed
  (`await act(async () => {})`, `waitFor`). A clean run has no React
  `act(...)` warnings and no Vite config-loader warnings.
- Consolidate near-duplicate cases with `it.each` or grouped assertions.
  Keep unit and integration overlap only when each level catches a different
  regression.
- Use TDD for new behavior: write the failing test, implement, then verify.
- When using fake timers, restore them even on failure and flush pending
  promises before asserting or finishing the test.
- For bugs or flakes, reproduce first and use a systematic debugging pass
  before changing code.

## Generated and local-only files

- **Do not edit** `dist/`, `coverage/`, `examples/basic/dist/`, or
  `node_modules/`; they are build outputs.
- `PLAN.md` and `.superpowers/` are gitignored local working notes. Never commit
  them. Tracked documentation is `README.md` and `docs/`.
- If a local plan or ledger exists, it records implementation rulings, but
  the code, tests, and tracked docs are the durable source of truth.

## Browser support

Targets evergreen Chrome, Edge, Firefox, and Safari, plus iOS Safari 16 and
newer. The reader relies on CSS custom properties, `aspect-ratio`, Pointer
Events, `ResizeObserver`, and `AbortController`. Fullscreen and
screen-orientation lock are feature-detected; rotation lock is only offered
where the browser exposes it, and a failed lock is reported inline.

The package entry stays under the 47,500 B entry/initial-closure budget enforced
by `scripts/check-closure.mjs`. `ProgressBar`, the settings/chapters/shortcuts
panels, the toolbar rail, the chapter selector, the end card, and the long-strip
layout are lazy chunks loaded on first use, so that literal budget is not the
total JavaScript fetched on first paint. The comments panel is rendered inline
because its body is a host slot.

## Git and release

- Follow the existing Conventional Commit style (`feat:`, `fix:`, `docs:`,
  `chore:`, `test:`).
- Do not commit or push unless the user asks. Never commit ignored files.
- Versioning is manual: bump `version` in `package.json` by hand and push a
  matching `v<version>` tag. The build injects that version into the bundle and
  `scripts/check-version.mjs` verifies it.
- Publishing runs in the `Release` workflow from a tag on `main`, using npm
  trusted publishing (OIDC) and staged publishing; no npm token is stored in the
  repository and a maintainer approves each version with 2FA.
- `CI` runs on every push and pull request by calling the reusable
  `verify.yml`; `Release` calls the same workflow before publishing.

### Releasing

Releases are tag-driven; there is no automated versioning.

1. Bump `version` in `package.json` by hand (semver) and commit it on `main`.
2. Tag the commit and push the branch and tag together:

   ```bash
   git tag v0.3.0
   git push origin main v0.3.0
   ```

3. The `Release` workflow then:

   - checks the tag matches `package.json` and that the commit is on `main`
   - runs the full verification from `verify.yml` (install, build, lint, format
     check, typecheck, tests with coverage, `publint`, `attw`, the example
     consumer, and the website)
   - stages the package with `npm stage publish --provenance` through npm
     trusted publishing; nothing is installable yet

4. Approve the staged version with 2FA, from the **Staged Packages** tab on
   npmjs.com or the CLI:

   ```bash
   npm stage list
   npm stage approve <stage-id>
   ```

5. Re-run the `Release` workflow (`gh run rerun <run-id>`) to create the GitHub
   release with generated notes. Staging is skipped because the version is now
   live.

A staged version occupies its semver slot and cannot be re-staged: reject a bad
one with `npm stage reject <stage-id>` before tagging a fixed version. Re-running
the workflow before approval fails at the stage step for the same reason.

One-time setup: on npmjs.com, open the package's **Settings → Trusted
publisher → GitHub Actions** and allow repository `komabox/reader`, workflow
`release.yml`, with the **stage publish** permission. From the CLI:

```bash
npm login
npm trust github komabox-reader \
  --repo komabox/reader \
  --file release.yml \
  --allow-stage-publish
```

`--allow-publish` (direct `npm publish`) is not enough. The registry allows one
trust per package, so replace an existing configuration with `npm trust list`
then `npm trust revoke --id <id>` before creating the staged one. A brand-new
package must exist on the registry before trusted publishing can be configured,
so bootstrap it with one manual `pnpm release` first. Staged and trusted
publishing both need npm 11.15+, which is why the publish job runs on Node 24
even though the package supports Node 22.18.

Manual publishing is the break-glass path only: run `pnpm release`
(`pnpm build && pnpm publish`) from a clean `main` checkout with npm credentials
for the package. `pnpm release` picks up `publishConfig.access: "public"` from
`package.json`.

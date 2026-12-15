# Theming

The reader ships one scoped stylesheet. Every rule is prefixed `kx-` or scoped under `.kx-reader`, and there is no Tailwind or host-CSS dependency. Colours, type, radii, and layout measurements are exposed as `--kx-*` custom properties.

## Public `--kx-*` variables

| Variable             | Dark default                                       | Light default               | Source | What it controls                                                                                                                                                                              |
| -------------------- | -------------------------------------------------- | --------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--kx-bg`            | `#0a0a0a`                                          | `#f7f7f7`                   | CSS    | Reader background.                                                                                                                                                                            |
| `--kx-fg`            | `#f5f5f5`                                          | `#171717`                   | CSS    | Primary text and icon colour.                                                                                                                                                                 |
| `--kx-muted`         | `#a3a3a3`                                          | `#525252`                   | CSS    | Secondary text and metadata.                                                                                                                                                                  |
| `--kx-panel`         | `rgba(23, 23, 23, 0.96)`                           | `rgba(255, 255, 255, 0.97)` | CSS    | Settings, chapter, comments, and shortcuts panels; toolbar surface.                                                                                                                           |
| `--kx-border`        | `rgba(255, 255, 255, 0.14)`                        | `rgba(0, 0, 0, 0.14)`       | CSS    | Dividers, button surfaces, hover states.                                                                                                                                                      |
| `--kx-accent`        | `#19a66f`                                          | `#19a66f`                   | CSS    | Active controls, focus ring, primary buttons.                                                                                                                                                 |
| `--kx-danger`        | `#f87171`                                          | `#f87171`                   | CSS    | Error text and failed-page affordances.                                                                                                                                                       |
| `--kx-radius`        | `10px`                                             | `10px`                      | CSS    | Buttons, panels, and rails.                                                                                                                                                                   |
| `--kx-font`          | `system-ui, -apple-system, "Segoe UI", sans-serif` | same                        | CSS    | Reader typography.                                                                                                                                                                            |
| `--kx-gap`           | `0px`                                              | `0px`                       | inline | Long-strip gap between pages, from `settings.gap`; paged spreads ignore it.                                                                                                                   |
| `--kx-strip-width`   | `70%`                                              | `70%`                       | inline | Long-strip page width, from `settings.stripWidth` (70% desktop, 100% phone).                                                                                                                  |
| `--kx-page-aspect`   | `2 / 3`                                            | `2 / 3`                     | inline | Reserved paged aspect ratio; the first loaded page replaces it with a measured ratio such as `0.7`.                                                                                           |
| `--kx-zoom`          | `1`                                                | `1`                         | inline | Reserved for a future release (always `1`).                                                                                                                                                   |
| `--kx-bar-size`      | `44px`                                             | `44px`                      | inline | Icon-button hit target.                                                                                                                                                                       |
| `--kx-progress-size` | `4px`                                              | `4px`                       | CSS    | Visible progress-track thickness; grows to 4× on hover, keyboard focus, and scrub, extending inward from the reader edge. The track keeps a wider transparent pointer surface along its edge. |
| `--kx-chrome-size`   | `48px`                                             | `48px`                      | inline | Header height and toolbar/progress offsets.                                                                                                                                                   |
| `--kx-natural-width` | `0px`                                              | `0px`                       | inline | Reserved layout hook; currently emitted as `0px`.                                                                                                                                             |

The root also sets `color-scheme: dark`, switching to `light` with the light theme.

Other `--kx-*` properties in the stylesheet, such as `--kx-panel-progress`, `--kx-panel-shift`, and `--kx-progress-track-size`, are component-internal implementation details and may change between releases.

Variables marked **inline** are written into the root `style` by the component. A CSS rule on `.kx-reader` loses to an inline style, so change those through `settings` (for `--kx-gap`, `--kx-strip-width`, `--kx-page-aspect`) or through the `style` prop, which is merged last and wins. `--kx-bar-size` and `--kx-chrome-size` are also inline; override them with `style={{ "--kx-chrome-size": "64px" }}` rather than a class.

## Dark and light

```tsx
<Reader source={source} theme="dark" />
<Reader source={source} theme="light" />
```

`theme` defaults to `"dark"` and is rendered as `data-theme="dark" | "light"` on `.kx-reader`. The light theme overrides the colour tokens and `color-scheme`. There is no automatic "system" value; pick one yourself:

```tsx
const prefersLight =
  typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches;

<Reader source={source} theme={prefersLight ? "light" : "dark"} />;
```

The reader is SSR-safe, but decide the theme after mount (or from a server cookie) if hydration must match exactly.

## Scoped CSS

Pass a class through `className`; it is appended to `kx-reader`, so a compound selector is enough:

```tsx
<Reader source={source} className="manga-theme" />
```

```css
/* app.css, imported after the package stylesheet */
.manga-theme.kx-reader[data-theme="dark"] {
  --kx-bg: #0d0b12;
  --kx-panel: rgba(24, 19, 36, 0.96);
  --kx-accent: #c084fc;
  --kx-border: rgba(192, 132, 252, 0.24);
  --kx-radius: 14px;
  --kx-font: "Iowan Old Style", "Palatino Linotype", serif;
}

.manga-theme.kx-reader[data-theme="light"] {
  --kx-bg: #fbf8ff;
  --kx-fg: #241b33;
  --kx-muted: #6b5f7d;
  --kx-panel: rgba(255, 255, 255, 0.97);
  --kx-accent: #7c3aed;
}
```

Scoping to the reader means multiple readers with different themes can coexist:

```css
.reader-a.kx-reader {
  --kx-accent: #19a66f;
}
.reader-b.kx-reader {
  --kx-accent: #3b82f6;
}
```

## State hooks

Use the root data attributes for conditional styling without extra props:

```css
/* Hide the built-in progress track in a compact embed. */
.compact.kx-reader[data-mode="strip"] .kx-progress {
  display: none;
}

/* Different chrome treatment when a panel is open. */
.kx-reader[data-panel="settings"] .kx-chrome__header {
  opacity: 0.5;
}

/* Respect the reader's reduced-motion signal. */
.kx-reader[data-reduced-motion="true"] .kx-spread {
  transition: none;
}
```

Available attributes: `data-theme`, `data-mode`, `data-direction`, `data-chrome`, `data-progress`, `data-panel`, `data-fullscreen`, `data-fullscreen-fallback`, and `data-reduced-motion`. The reader already honours `prefers-reduced-motion` by disabling transitions and smooth scrolling.

## Accessibility notes

- Focus rings use `--kx-accent` through `:focus-visible`; keep the accent readable against both `--kx-bg` and `--kx-panel`.
- Text contrasts should be checked after changing `--kx-fg`, `--kx-muted`, or `--kx-panel`; the defaults target WCAG AA for body text.
- The reader sets `color-scheme` so native form controls and scrollbars follow the theme.

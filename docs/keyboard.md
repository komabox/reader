# Keyboard shortcuts

The reader listens for shortcuts on the window while it is mounted. The table below is the full keymap; the in-reader Help dialog (`?`, `H`, or the toolbar rail's help button) shows most of it under its Keyboard shortcuts section.

| Context        | Keys                                                      | Action                                               |
| -------------- | --------------------------------------------------------- | ---------------------------------------------------- |
| Paged          | <kbd>←</kbd> <kbd>→</kbd>                                 | Previous or next page; the mapping swaps in RTL.     |
| Paged          | <kbd>Space</kbd>                                          | Next page.                                           |
| Paged (double) | <kbd>G</kbd>                                              | Toggle offset double pages.                          |
| Long strip     | <kbd>↑</kbd> <kbd>↓</kbd> <kbd>PgUp</kbd> <kbd>PgDn</kbd> | Scroll one step.                                     |
| Long strip     | <kbd>Space</kbd>                                          | Scroll one step down.                                |
| Long strip     | <kbd>Home</kbd> <kbd>End</kbd>                            | Jump to the top or bottom of the chapter.            |
| Long strip     | <kbd>←</kbd> <kbd>→</kbd>                                 | Previous or next chapter.                            |
| All            | <kbd>[</kbd> <kbd>]</kbd>                                 | Previous or next chapter.                            |
| All            | <kbd>P</kbd>                                              | Play or pause auto scroll / auto page turn.          |
| All            | <kbd>C</kbd>                                              | Open the chapter list.                               |
| All            | <kbd>M</kbd>                                              | Open comments, when `slots.comments` is supplied.    |
| All            | <kbd>S</kbd>                                              | Open reader settings.                                |
| All            | <kbd>F</kbd>                                              | Enter or leave fullscreen.                           |
| All            | <kbd>X</kbd>                                              | Hide or show the controls.                           |
| All            | <kbd>?</kbd> <kbd>H</kbd>                                 | Open or close the Help dialog.                       |
| All            | <kbd>Esc</kbd>                                            | Close a panel; exits this reader's fullscreen first. |

## Resolution rules

- Mode-specific keys win. `←`/`→` turn pages in single and double mode but change chapters in long strip; `G` only resolves in double mode.
- Typing targets are ignored: `INPUT`, `TEXTAREA`, `SELECT`, and `contenteditable` elements keep their keys.
- Focused buttons, links, sliders, and other interactive controls keep Space, Enter, the arrow keys, Home/End, and PgUp/PgDn. Escape is special-cased so it can still close a panel or leave fullscreen.
- `Meta`, `Ctrl`, and `Alt` chords are ignored, so browser and OS shortcuts keep working. `?` is matched as its own key.
- While a panel is open, only <kbd>Esc</kbd> or the shortcut that opened it resolves, closing the panel without leaking shortcuts to the reader. The toolbar rail stays visible with the chrome; a middle double tap toggles the whole chrome overlay.
- A held scroll key repeats immediately and always jumps instantly, even when `scrollStyle` is `"smooth"`. A single press follows `scrollStyle` unless the OS requests reduced motion.

## Overriding the Help dialog copy

The Help dialog's table headings, row text, gesture note, and Komabox Reader section copy live outside `ReaderMessages`. Override them with `labels.shortcuts`, keyed by stable row ids. Every field is additive.

```tsx
<Reader
  source={source}
  labels={{
    shortcuts: {
      headings: { context: "Contexte", keys: "Touches", action: "Action" },
      rows: {
        "open-settings": { context: "Partout", action: "Réglages" },
        "toggle-fullscreen": { action: "Plein écran" },
      },
      about: {
        heading: "À propos du lecteur",
        versionLabel: "Version {version}",
        docs: "Documentation",
        repository: "GitHub",
      },
    },
  }}
/>
```

Row ids: `strip-scroll-keys`, `strip-space`, `strip-jump`, `paged-turn`, `paged-space`, `paged-toggle-offset`, `chapter-prev-next`, `auto-play`, `open-chapters`, `open-comments`, `open-settings`, `toggle-fullscreen`, `toggle-chrome`, `open-shortcuts`, `close-panel`.

To rename the dialog title, its shortcuts section heading, or the close button, use `messages.help`, `messages.shortcuts`, and `messages.close`. Other reader copy is listed in [api.md](api.md#readermessages).

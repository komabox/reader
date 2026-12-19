# Touch, gestures & mobile

`komabox-reader` handles pointer and touch interactions through Pointer Events so mouse, touch, and stylus input behave consistently across desktop browsers, tablets, and phones (including iOS Safari 16+).

## Tap zones

The reading surface is divided horizontally into three equal thirds:

| Zone   | Paged (`ltr`)             | Paged (`rtl`)             | Long strip                |
| ------ | ------------------------- | ------------------------- | ------------------------- |
| Left   | Previous page             | Next page                 | —                         |
| Middle | Double tap toggles chrome | Double tap toggles chrome | Double tap toggles chrome |
| Right  | Next page                 | Previous page             | —                         |

- A pointer press counts as a tap only when travel stays under 8 px and release happens within 250 ms. Long presses and drags never misfire as taps.
- Middle-third double taps toggle the chrome overlay (`data-chrome="visible" | "hidden"`) when two taps land within 280 ms.
- Taps on `<button>` elements inside the stage (such as page retry buttons) are left to the button and do not turn pages.

## Drags and swipes (paged modes)

In `single` and `double` modes, horizontal drags and swipes follow `settings.direction` (`ltr` drags left for next; `rtl` drags right for next).

### Live drag preview (`pageTurnAnimation: true`)

- Once horizontal motion passes 8 px and stays more horizontal than vertical (1.2× horizontal-to-vertical ratio), the reader captures the pointer and moves the current and adjacent spreads live with the finger (`--kx-drag-current` and `--kx-drag-neighbor`).
- Dragging past the first or last spread applies 0.25× edge resistance (`data-drag="edge"`) and snaps back on release.
- Releasing commits a page turn when the drag crosses 20% of the stage width (at least 24 px) or is a quick fling (at least 40 px within 300 ms). Advancing past the final spread opens the end-of-chapter card.
- Smaller releases snap back smoothly.

### Non-animated swipes (`pageTurnAnimation: false` or reduced motion)

When `pageTurnAnimation` is disabled or the user has `prefers-reduced-motion: reduce` enabled, live dragging is turned off and quick horizontal swipes (at least 40 px within 600 ms) switch spreads immediately.

## Progress bar scrubbing

The progress bar (`left`, `top`, `right`, or `bottom`) maps one segment per spread and stays visible even when the chrome auto-hides:

- Click or drag along the track to scrub directly to any spread.
- Hovering, focusing, or scrubbing thickens the track inward (`--kx-progress-size` expands 4×) and displays the target page number.
- `top` and `bottom` tracks automatically mirror in `rtl` mode.

## Fullscreen & iOS Safari fallback

Pressing `F` or the toolbar fullscreen button requests native fullscreen (`Element.requestFullscreen`) on the `.kx-reader` root element.

- `data-fullscreen="true"` is set whenever **this** reader owns fullscreen (another reader or a `<video>` element elsewhere on the page does not claim this reader's state).
- **iPhone WebKit fallback:** Safari and third-party browsers on iPhone do not expose `Element.requestFullscreen` for arbitrary elements. When native fullscreen is unavailable or rejected, the reader switches to a fixed viewport-filling layer and sets `data-fullscreen-fallback="true"` alongside `data-fullscreen="true"`. Pressing `Esc` or the fullscreen button exits it cleanly.

## Screen orientation lock

When the browser exposes `screen.orientation.lock`, the **Lock rotation** toggle appears under **Controls** in the settings panel.

- Enabling rotation lock requests fullscreen first when needed (many mobile browsers require fullscreen before locking orientation), then locks to the current orientation type.
- Leaving fullscreen, disabling the setting, or unmounting the reader releases the lock so `Esc` always exits cleanly.
- If the browser rejects the lock request, the error is shown inline in the settings panel (prefixed with `messages.rotationLockFailed`) rather than throwing.

## Phone defaults

When the browser reports a coarse pointer (`(pointer: coarse)`) or the initial viewport width is under 640 px, the reader selects phone defaults:

- `mode`: `"single"` (instead of `"double"`)
- `stripWidth`: `100`% (instead of `70`%)
- `autoScroll.speed`: `150` px/s and `pageTurnInterval`: `8` s
- `scrollStep.pixels`: `800` px
- Desktop-only controls (`stretchSmallImages`, `scrollStyle`) are hidden from the settings panel.

See [Keyboard shortcuts](keyboard.md) for the full desktop keymap and [API reference — DOM contract](api.md#dom-contract) for gesture data attributes.

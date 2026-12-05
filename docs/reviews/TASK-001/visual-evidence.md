# TASK-001 visual evidence (round 1 fixes)

Captured 2026-12-04 against the working tree with the M-4, L-2, and L-3 fixes
applied. The no-cost in-app browser tool was not available in this environment,
so the checks used the installed Google Chrome flatpak
(158.0.8127.107) in headless mode over the Chrome DevTools Protocol. The page
was served by a host Vite dev server at `http://127.0.0.1:5173` after stopping
only `the-simsis-web-1`; the container `game-server` stayed on
`http://127.0.0.1:8788` and the room connection reported `En línea`.

Viewport sizes were set with `Emulation.setDeviceMetricsOverride` at device
scale factor 1. Measured `window.innerWidth`/`window.innerHeight` matched every
target exactly. `mobile: false` was used for all viewports, so the 390x844 check
is a narrow desktop viewport rather than a mobile browser emulation.

## Viewport results

| Viewport | innerWidth x innerHeight | Document scrollWidth / clientWidth | HUD scrollWidth / clientWidth | Horizontal overflow | Minimum visible text |
| -------- | ------------------------ | ---------------------------------- | ----------------------------- | ------------------- | -------------------- |
| 1440x900 | 1440 x 900               | 1440 / 1440                        | 1440 / 1440                   | No                  | 12 px                |
| 1280x900 | 1280 x 900               | 1280 / 1280                        | 1280 / 1280                   | No                  | 12 px                |
| 820x900  | 820 x 900                | 820 / 820                          | 820 / 820                     | No                  | 12 px                |
| 600x900  | 600 x 900                | 600 / 600                          | 600 / 600                     | No                  | 12 px                |
| 390x844  | 390 x 844                | 390 / 390                          | 390 / 390                     | No                  | 12 px                |

At 1280x900, every direct text node in the HUD and in each of the eight open
panels was audited. The minimum computed font size was 12 px in all cases and
the below-12 px list was empty. The audit skipped `.sr-only`, hidden elements,
and elements without an own text node. Panel content also reported
`scrollWidth <= clientWidth` for all eight panels.

## Panels, Escape, backdrop, focus

All eight panels were opened and closed at 1440x900 and at 390x844:
missions, friends, shop, map, home, avatar, settings, notifications.

- Each panel reported `dialog.open === true` after its opener was focused and
  clicked.
- The dialog contained the focused element after opening.
- The close button closed the panel and `document.activeElement` returned to the
  exact opener button.
- Escape closed the missions panel and restored focus to the nav opener at both
  1440x900 and 390x844.
- A backdrop click at `(10, 10)` (desktop) and `(5, 5)` (mobile) closed the
  missions panel and restored focus to the nav opener.
- No panel or HUD horizontal overflow was found at either width.

## Screenshots

| File                                           | Purpose                                               |
| ---------------------------------------------- | ----------------------------------------------------- |
| `desktop-1440x900-hud.png`                     | Default HUD, 1440x900                                 |
| `desktop-1440x900-panel-missions.png`          | Missions panel                                        |
| `desktop-1440x900-panel-friends.png`           | Friends panel                                         |
| `desktop-1440x900-panel-shop.png`              | Shop panel                                            |
| `desktop-1440x900-panel-map.png`               | Map panel                                             |
| `desktop-1440x900-panel-home.png`              | Home panel                                            |
| `desktop-1440x900-panel-avatar.png`            | Avatar panel                                          |
| `desktop-1440x900-panel-avatar-actions.png`    | Avatar panel scrolled to reset/save actions           |
| `desktop-1440x900-panel-settings.png`          | Settings panel                                        |
| `desktop-1440x900-panel-settings-selected.png` | Settings with selected segmented control              |
| `desktop-1440x900-panel-notifications.png`     | Notifications panel                                   |
| `desktop-1280x900-hud.png`                     | 1280 px text-size and layout check                    |
| `tablet-820x900-hud.png`                       | 820 px responsive HUD                                 |
| `tablet-820x900-panel-missions.png`            | Bottom-sheet panel at 820 px                          |
| `mobile-600x900-hud.png`                       | 600 px responsive HUD                                 |
| `mobile-390x844-hud.png`                       | 390x844 responsive HUD                                |
| `mobile-390x844-panel-home.png`                | Bottom sheet at 390x844                               |
| `mobile-390x844-panel-settings.png`            | Bottom sheet and selected language control at 390x844 |

`visual-evidence.json` contains the raw measurements, panel results, computed
colors, and screenshot paths. `contrast-evidence.json` contains the numeric
contrast calculations.

## Accent contrast

All filled accent controls now use solid `--accent-control: #bf4a42` with
`--on-accent: #fffaf3`. Hover uses `#ad3f38`.

| Pair                   | Ratio  | Result |
| ---------------------- | ------ | ------ |
| `#fffaf3` on `#d95f56` | 3.53:1 | Fail   |
| `#fffaf3` on `#bf4a42` | 4.73:1 | Pass   |
| `#fffaf3` on `#ad3f38` | 5.70:1 | Pass   |

Computed styles confirmed the same pair for the primary button, chat send,
pressed nav item, pressed icon button, notification badge, selected segmented
control, and self avatar tag. The chat send hover was measured while hovered.

## Limitations

- Headless software WebGL rendered the 3D scene; HUD screenshots and
  measurements are from the real DOM and CSS, but GPU-specific visual
  performance was not measured.
- 390x844 is a viewport emulation, not a physical-device or touch test.
- No horizontal overflow was found, but browser scrollbar differences at other
  zoom levels were not tested.

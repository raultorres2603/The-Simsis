# 06 — HUD

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-29
> **Source of truth:** `apps/web/src/ui/Hud.tsx`, `apps/web/src/ui/panels/AvatarPanel.tsx`, `apps/web/src/ui/panels/SettingsPanel.tsx`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-015-fullscreen-and-contextmenu.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-055-needs-system.md`
> **Related code:** `apps/web/src/ui/data.ts`, `apps/web/src/ui/hud/ActionMenu.tsx`, `apps/web/src/ui/hud/ZoomControls.tsx`, `apps/web/src/ui/hud/useFullscreen.ts`, `apps/web/src/game/systems/sceneContextMenu.ts`, `apps/web/src/ui/panels/PanelHost.tsx`, `apps/web/src/game/scene/SpeechBubbles.tsx`, `apps/web/src/game/settings/GraphicsConfig.ts`, `apps/web/src/ui/hud/NeedsHud.tsx`, `apps/web/src/ui/hud/CareButtons.tsx`

> **Player question:** What does every screen element mean, and when is it live?

> **In this build:** The HUD is a Spanish-first shell over the 3D plaza: a profile and currency bar,
> four navigation buttons, a chat dock, three dock cards, zoom controls, a toast, and eight modal
> panels. The right stack also has a dedicated browser-fullscreen button. Right-clicking a bench adds a
> radial action menu. Chat messages also appear as glass speech bubbles above the author in the 3D
> scene. The Avatar panel is a split character creator with a 3D studio preview and five colour groups; the
> Settings panel has the four graphics tiers. Several other elements are clearly labeled fixtures.

## HUD regions

| Region          | Where it is                  | What it contains                                                                                     |
| --------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| Top bar         | Across the top               | Profile chip, XP, coins, gems, connection status, latency, notifications, messages, settings.        |
| Left navigation | Under the profile, left edge | Missions, work, friends, shop, and map buttons with icons, labels, and badges.                       |
| Chat dock       | Lower-left, above the dock   | Title, status, live or demo transcript, composer, send button, close button.                         |
| Bottom dock     | Across the bottom            | Home, avatar, and neighborhood cards with illustrations and meta lines.                              |
| Zoom stack      | Right edge above the dock    | Needs panel, Wake/Eat/Drink buttons, Wave, zoom in, zoom out, camera reset, fullscreen, key hint.    |
| Action menu     | Screen position of the click | Radial glass menu with one button per advertised object action, a centre close button, and tooltips. |
| Speech bubbles  | Above character heads        | Chat text for local and remote characters, up to two per player.                                     |
| Toast           | Near the lower edge          | Short status messages such as a rate-limit warning or a saved style.                                 |
| Panel host      | Top layer over the scene     | One native dialog at a time, rendered from the active panel ID.                                      |

The HUD layer is pointer-transparent by default and restores pointer events on its controls. The
scene layer is presentational and hidden from assistive technology; the HUD is the control surface.

## Top bar details

| Element            | Meaning                                                                | State                                              |
| ------------------ | ---------------------------------------------------------------------- | -------------------------------------------------- |
| Profile chip       | Your name, prototype badge, level, and XP bar. Opens the avatar panel. | Live for the local profile; level/XP are fixtures. |
| Money              | The signed-in account's balance in euros.                              | Live read-only.                                    |
| Gems               | The signed-in account's formatted gem balance.                         | Live read-only.                                    |
| Status chip        | Room connection state and player count.                                | Live.                                              |
| Latency            | Round-trip time when online and available.                             | Live when the room reports it.                     |
| Notifications bell | Opens the notifications panel; shows a static `3` badge.               | Fixture panel; badge is a constant.                |
| Messages button    | Shows or hides the chat dock.                                          | Live.                                              |
| Settings gear      | Opens the settings panel.                                              | Live.                                              |

The profile chip's level and XP come from shared constants in
[`gameplay.ts`](../../packages/game-config/src/gameplay.ts); they remain fixtures. Coins and gems read
the store, which is filled from the signed-in account's `wallets` row (2,000 € and 0 gems on a
fresh account). The browser can read a balance but has no write path. The bell badge is still a static
count, not unread state.

### Status mapping

| Room state     | Top bar and chat label                            | Notes                                                              |
| -------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| `offline`      | `chat.connection.offline` (“Local demo”)          | Multiplayer is disabled or the client closed the socket.           |
| `connecting`   | `chat.connection.connecting`                      | First connection attempt.                                          |
| `online`       | `top.online` with the roster count                | The count includes you because the roster includes self.           |
| `reconnecting` | `chat.connection.reconnecting`                    | An unexpected close triggered the backoff loop.                    |
| `error`        | `chat.connection.full` or `chat.connection.error` | `full` when `lastError` is `room-full`; otherwise a generic error. |

Latency is shown only when the room is online and a value is available. The same mapping is shared
by the top bar, the chat header, and the settings panel through
[`data.ts`](../../apps/web/src/ui/data.ts).

## Zoom stack and fullscreen

The right action stack keeps five distinct actions: Wave, zoom in, zoom out, camera reset, and
fullscreen. Camera reset uses the `Maximize` icon and only restores the default zoom and camera
follow. Fullscreen uses `Maximize2` when windowed and `Minimize2` when fullscreen.

- The fullscreen button requests whole-document fullscreen on `document.documentElement`, so the HUD,
  toast, and native panel dialogs remain visible and usable. The scene keeps the existing full-viewport
  layout and React Three Fiber viewport handling; no second WebGL context is created.
- State is derived only from `document.fullscreenElement` and the `fullscreenchange` event. An external
  browser `Esc`, another tab action, or the button updates the icon and accessible name the same way;
  no optimistic icon change or polling is used.
- The accessible name is `hud.fullscreen` (`Pantalla completa`) when windowed and
  `hud.exitFullscreen` (`Salir de pantalla completa`) when fullscreen. This is an action-label change,
  not `aria-pressed`.
- Unsupported contexts and rejected requests keep the button enabled, change no display state, and
  show one `hud.fullscreenUnavailable` toast in the existing polite status region.
- The button is a native 44 × 44 CSS-pixel control with the existing 3 px focus-visible ring. It is
  keyboard operable with `Enter` and `Space`; the browser owns `Esc`.

Right-clicking the scene uses what is there and never opens the browser menu; chat, panels, and HUD controls keep native copy
and paste behavior. The scene guard lives in
[`sceneContextMenu.ts`](../../apps/web/src/game/systems/sceneContextMenu.ts).

## Needs panel (TASK-055)

The top of the right stack shows the five needs of a signed-in player:

- Each row has an icon (fork and knife, droplet, lightning bolt, toilet, shower head), the name (read to screen readers
  only while compact), a bar and the number.
  Colours follow the need (sage, water blue, violet, mustard, teal) and turn gold when Low and coral when Critical
  or Empty. The status word (Low, Critical, Empty) is always printed when the bar is not Normal, so
  status never depends on colour alone.
- Bands: Normal above 50, Low 25–50, Critical below 25, Empty at 0.
- The panel is compact by default. The toggle expands it to show every status and short hints (buy
  food or a drink at a café, find a bed in the furniture store, use the bathroom at home). The toggle reports `aria-expanded`.
- Each bar is a `role="meter"` with a spoken value. A polite live region announces a need that
  becomes Critical or Empty.
- Between server updates the bars are smoothed locally and repainted every two seconds, never per
  frame. Offline they freeze. If the server cannot provide needs, the panel says they are
  unavailable.
- Below the panel, **Wake up** appears while you are asleep and **Stay up** while you are still going to bed, and **Eat** or **Drink** appears while
  you hold café food or a drink. Eat/Drink is disabled (with a reason toast) offline, asleep or
  while a previous eat or drink is still waiting for the server or being finished.

## Action menu

Right-clicking a seat, a bed, a cooked dish, a dirty plate, a toilet, a shower or a bathtub opens a radial popover at the click position. `menuOptions.ts` says what
is in it:

- The overlay is full-screen so a backdrop click closes it; the radial cluster is clamped at least
  112 px from the viewport edges so it stays visible on small screens.
- Actions are laid out on a 78 px radius starting at the top. Each button is a 56 px glass circle
  with a lucide icon. The centre is a 44 px close button.
- Hovering or focusing a button shows its localized tooltip (`actions.sit`, `actions.stand`, and so
  on). Buttons use `aria-label`, visible focus rings, and a short fade-in; reduced motion removes the
  fade and scale transitions.
- A café chair at a table adds **Eat at the table** or **Drink at the table** (`actions.dine`,
  `actions.dineDrink`) while you hold an item.
- Choosing Sit closes the menu, walks the character to the seat approach, and starts the sit
  transition. Choosing anything that fails server validation shows the action toast.
- While a character is seated, a small armchair badge appears in its name tag; it is decorative and
  `aria-hidden`, because the seat state is already visible in the pose and the menu.
- The Wave button uses `aria-disabled` while seated, while eating or drinking, or inside a sit/stand/talk window and shows the
  localized blocked toast instead of sending. A Wave that arrived while an incompatible overlay or
  LOD briefly blocked it may render once the body is released inside the `500 ms` freshness window;
  a stale one expires. No HUD region, style, or accessibility contract changes for this behavior.
- The dish offers **Have a serving**, **Store in the fridge** and **Throw away**; the plate, **Wash up** and **Put in the dishwasher**
  (TASK-087). What cannot be done stays visible and disabled, with its reason.
- A toilet, a shower and a bathtub have one action each (TASK-091), disabled while somebody uses it.
- A full object (for example a bed with a sleeper) keeps its actions visible but `aria-disabled`,
  with a reason in the label and a toast on click.
- `Escape` closes the menu. The menu is not a modal dialog; the world keeps rendering behind it.

## Speech bubbles

Chat messages appear above the author's head for five seconds:

- The bubble is a rounded glass panel with a downward tail, a maximum width of 300 px, 14 px body
  text, and a 200 ms fade in and fade out.
- Each player keeps at most two bubbles. The newest sits closest to the head; the older one stacks
  above it, and when a third arrives the oldest fades out over 200 ms instead of vanishing.
- Bubbles are rendered through drei `Html` inside the character group, so they follow local movement
  and remote interpolation and are hidden with the character at LOD distance.
- The bubble is `aria-hidden`; the chat log remains the accessible transcript. Chat text is user
  content and is not translated.

## The eight panels

| Panel         | What it shows                                                                                                                                                  | Status           | What is live                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missions      | Three mission cards with progress bars and reward chips.                                                                                                       | `PROTOTYPE ONLY` | Nothing; claim is disabled.                                                                                                                             |
| Friends       | Demo neighbors merged with connected guests, with location and status.                                                                                         | Hybrid           | Guest rows and the online count; invites are local.                                                                                                     |
| Shop          | Six items across clothing, furniture, and accessories.                                                                                                         | `PROTOTYPE ONLY` | Nothing; no prices or purchase action.                                                                                                                  |
| Map           | The map you are on (the plaza diagram, or the mall ground or first-floor plan) and a place list.                                                               | In this build    | The "you" marker follows the local position; plaza, mall and mall first floor show a current badge; café, park and home stay disabled as "coming soon". |
| Home          | Address, size and rent of your flat, two travel buttons, and the residents of both buildings of your street.                                                   | `LIVE`           | Reads `homes` and `street_residents`, saves `profiles.wall_view`; see [Your home](#home-panel-task-073).                                                |
| Avatar        | Split creator: 3D studio preview with light/dark stage, Man/Woman selector, hairstyle, facial hair and eye colour, five colour groups, name, Save and Discard. | In this build    | Draft editing, live preview, saved look and name, account persistence.                                                                                  |
| Settings      | Language, graphics tiers, engine, device data, adapter preference, controls help, camera reset, connection, and about.                                         | In this build    | Language, graphics, adapter, camera reset; connection is read-only.                                                                                     |
| Notifications | Three read-only update cards.                                                                                                                                  | `PROTOTYPE ONLY` | Nothing; no read state or actions.                                                                                                                      |

The friends panel is the only hybrid: it always shows five demo neighbors, and it adds real connected
guests (excluding you). The online count reflects the merged rows. Inviting a row toggles a local
label and shows a toast; it sends nothing over the network and stores nothing.

> **Prototype note:** Mission progress, reward amounts, shop ownership, home rooms, map destinations,
> notifications, missions and shop are fixtures. Money is real game money: jobs earn it and the
> shopping centre spends it, always on the server. Gems pay promotions, and nothing gives them yet. The copy may mention later phases;
> those mentions are not launch promises.

## Work panel and payslip (TASK-071)

The briefcase button in the left navigation opens the Work panel. Its badge shows `1` while the character has no job.

- With a job, the first card shows the position, the net salary and the hours towards the next payslip (of 72). The
  hours refresh when the panel opens and can lag up to five minutes.
- Below, the next promotion with its salary and its price in gems. The button asks for confirmation, with the focus on
  Cancel; without enough gems it is disabled and the text says how many are missing.
- Below are the rules, the six careers with their first position and salary range, and the last five payslips.
- **Accept** hires at once. With a job the button reads **Switch** and asks for confirmation in the same row, with
  the focus on Cancel.
- On a payday a dialog shows the pay, the rent and the new balance, whether you just signed in or are playing.
  Its title takes the focus, so a key typed in the game does not dismiss it.

## Home panel (TASK-073)

The **Your home** card of the bottom dock opens it.

- The first card shows the address, the size and the rent. **Go inside** takes you to your flat from anywhere and
  **Go to my street** to your building's door; the one for the place you are in is disabled.
- The list shows the five flats of each building on your street with the name of who lives there, or **Vacant**.
- **Inner walls** (TASK-074) has three options: **Skirting only**, **Half walls** (the first one) and **Full**. Inside the
  flat, a button with a brick wall beside **Wave** goes to the next one, and a notice says which. The choice is saved in
  the account.
- **Edit the flat** (TASK-076) opens the home editor. It only works inside the flat, where a button with a sofa beside the
  brick wall does the same.

## Home editor (TASK-076)

It takes the place of the usual HUD while it is open. See [the rules](systems.md#the-home-editor-task-076).

- **Top bar:** balance, undo, redo, **Discard** (it asks first), **Save changes** and what the changes cost.
- **Catalog:** a tab per room, with a picture, name and price of each piece; **Storage**; and **At home**, a list of what is
  in the flat, to choose a piece without pointing at it.
- **Chosen piece:** turn, store, sell for the price shown, or put down. It says why a piece does not fit.
- **Mouse:** a new piece follows the pointer until you click; one in the flat is dragged; dragging the floor moves the view.
- **Touch:** drag the piece and press **Place**. On a phone the catalog hides while a piece is chosen.
- **Keyboard:** arrows move, `R` turns, `Enter` puts down, `Esc` lets go, `Delete` stores, `Ctrl+Z` and `Ctrl+Shift+Z` undo and
  redo.
- **Ticket:** purchases, works, sales, total, balance and what is left. It cannot be paid without enough money.
- **Furniture / Works** (TASK-077) switches the catalog. Works has three tabs: partitions, walls and floors. The tool in
  hand shows its colours, whether it covers the whole room or a part, and the metres and the price of what is under the pointer.
  - **Mouse:** drag to draw a partition, or click its two ends; click a partition to pull it down, or drag for a stretch.
  - **Touch:** the same with a finger. On a phone the catalog hides while a tool is in hand.
  - **Keyboard:** arrows move the tool, `Enter` uses it (twice for a partition or a rectangle), `Esc` puts it away.

While it is open the characters are hidden and full inner walls are shown as half walls.

## Home delivery (TASK-082)

While something is on order, a bar over the bottom dock at home says where the workers are: on their way, at the door, or
how many pieces are ready. At the door it has a button, **Open the door**, that does the same as the sign over the front
door in the scene; the sign cannot be reached with the keyboard, the button can. A notice says when they arrive and when everything
is ready, wherever you are, and **Notifications** has a line about them. In the editor, **At home** marks what is still to be delivered.

## Furniture assembly (TASK-084)

- **On the ticket** of the editor, **Assembly service** has a checkbox with its price for each piece that comes in parts. Pieces that
  repeat are numbered. The total changes as you tick.
- **At home** a second bar says how many boxes there are, with **See boxes**. The list says the steps and the time left of each one, with
  **Assemble** or **Keep assembling**, and **Send for a worker** with its price. A right click on a box in the scene opens the same list.
- **While you build** the bar has the name of the piece, the step and **Stop**. A notice says when the piece can be used.
- In the editor, **At home** marks the boxes with **To be assembled**.

## Kitchen panel (TASK-087)

It opens when the character is asked to use the fridge, or with **Open the fridge** in the Home panel, and only at home.

- **Recipes** has a picture of each dish, its price a serving, the hunger it fills, how long it keeps and what furniture it misses. Below, the servings
  and one button with the total. While the payment waits, the button is disabled; a refusal says why and changes nothing.
- **In the fridge** lists each dish with its servings and how long it keeps, and serves or throws away from there. The dish on the worktop is
  in the list too, marked as such, but not in the number of the tab.
- With a dish half done, a notice over the recipes offers to go on or to throw it away, and no other can be paid until then.
- Until the room has sent the kitchen, both tabs say that there is no connection with the home. They do not say that the fridge is empty.
- Whatever is asked for, the character only sets off when the home has every piece the work goes through. Otherwise a notice names what is missing.
- **While cooking,** a bar over the scene has the dish, the step and **Stop**. The same bar offers to go on with a dish left half
  done, to serve or store the one on the worktop, and to wash the dirty plates, one thing at a time.
- **Use the furniture** in the Home panel has the wardrobe, the fridge, the nearest toilet and the nearest shower or bathtub. Seats and the bed are only used from the scene.

## Bathroom bar (TASK-091)

At home, over the bottom dock:

- **While you use it:** what the character does (peeing, pooping, undressing, washing, dressing). **Finish** appears only during the main part.
- **While others are leaving:** that you are waiting for them, with **Cancel**.
- **While somebody else washes** behind a closed door: that it is taken. A notice says the same when you walk into the door, and another one tells you
  that you are leaving when it was you who was inside.

## Café dialog (TASK-041)

Right-clicking a café counter walks the avatar to the counter, then opens a modal dialog over the live
scene: the café name, the clerk, the balance in euros, and the eight drinks with their prices and an order
button each. A button is disabled while an order is in flight or when the balance is below the price.
A refusal (signed out, price changed, not enough money, network error) shows a localized message
and changes nothing. On success the wallet updates, a toast confirms the drink, the dialog closes, and
the avatar holds the cup for up to ten minutes. Signing out clears the held item.

TASK-055 adds Drinks and Food tabs (arrow keys move between them). While you already hold something,
the order buttons are disabled and the dialog says what you are holding.

## Avatar panel

It opens only at a [wardrobe](systems.md#the-wardrobe-task-087). The avatar card and the profile chip take the character to it.

The Avatar panel is a native dialog with a studio preview on the left and a single scrollable column
of appearance and owned-item controls on the right.

- **Preview:** the real character stands in a studio with a soft ground shadow and a gentle
  idle animation. Drag to turn the view all the way round (TASK-040 slice 40C removed the old
  azimuth limit so bags can be inspected from behind). The preview also shows the worn shop items. A sun/moon button switches the studio between
  light and dark; the choice is remembered as a local UI preference and defaults to light. Narrow
  screens keep the preview pinned at the top while the controls scroll below it.
- **Live draft:** the studio previews the local base appearance draft together with the account's
  current equipment. Draft changes do not reach the scene, account, or `the-simsis-preferences`
  until Save. Equipment changes are independent of the draft.
- **Character and name:** a segmented Man/Woman control with `aria-pressed`, plus the name field.
  Names keep the shared 2–20 character and allowed-character rule.
- **Colours:** skin tone, hair colour, top, bottom, and shoes keep their palette swatches, selected
  ring, and `aria-pressed` state. Every swatch has a localized colour name, and the group heading
  repeats the current value, so selection is never colour-only.
- **Eye colour (TASK-062):** nine swatches that work like the other colours.
- **Hairstyle (TASK-059, TASK-062):** a segmented group of ten buttons (Short, Original, Ponytail, Bun,
  Long, Bob, Afro, Braid, Spiky, Curly) with `aria-pressed`, labelled by `avatar.hairStyle`, followed by the localized note
  `avatar.hair.note` (“The barber in the shopping centre has many more hairstyles.”). The
  preview updates at once; Save stores the existing `hairStyle` index. Owned barber styles and
  tints appear under Hair with a Worn badge on equipped items. The studio shows the equipped
  style and tint on open. Each overrides its corresponding base control until taken off.
- **Facial hair (TASK-060):** a segmented group of eleven buttons (None, Stubble, Moustache, Beard
  and seven more)
  below the hairstyle note; Save stores the `facialHair` index.
- **Save and Discard:** the sticky footer makes Save primary and Discard secondary. Save validates
  the draft, applies name and appearance through the existing store setters (so a signed-in account
  saves through TASK-031 persistence), shows the saved toast, and closes. Discard, the close button,
  and Escape write nothing and close; both footer buttons are disabled while the draft equals the
  opening state.
- **Owned clothes and accessories (TASK-040 slice 40C):** these appear by slot in the same column
  as the appearance settings. Taking off or equipping an item (including barber items) calls the
  `set_equipment` RPC immediately. The preview and plaza avatar update from the server result;
  Discard does not undo equipment changes. A polite status line announces changes and a localized
  toast reports typed errors. Purchases still happen in the fitting room (slice 40D), and bought
  items appear in customization as soon as the server receipt arrives.
- **Fitting room (TASK-040 slice 40D):** "Try on clothes" in the clerk dialog fades to black and
  opens a full-screen studio above the world: the character on the same rotating stage, category
  tabs (clothing, accessories), the shop catalogue and a cart. The cart stays in view while the list scrolls; on
  narrow screens it shrinks to the total and the checkout button. An item can be previewed on the
  character before buying; Add puts at most one item per slot in the cart. Deselecting a temporary
  preview restores displaced carted items in its affected slots, including a top and trousers hidden
  by a one-piece. Equipping an owned item displays it instead of conflicting previews without
  removing the carted items; while the server responds, a status announces the pending equip and
  preview, cart and checkout controls wait. The player can still leave. Checkout shows the receipt (price per line, total, current balance and balance after paying), blocks Pay with a
  reason when the cart is empty, the account is signed out or the balance is short, and shows the
  server's typed refusal (`insufficient_funds`, `already_owned`, `price_changed`, ...) without
  changing the wallet; after `already_owned` the client re-reads ownership from the server so a
  stale list repairs itself. Paying sends one idempotency key per cart, applies the returned receipt to
  the wallet and wardrobe, and shows "Purchase done". "Go out" and Escape fade out and use the
  shop-exit teleport; the cart is dropped. Reduced motion cuts the fades. At Barbería Marea the
  same room opens as "Peluquería" / "Salon" with a single "Pelo" / "Hair" listing split into
  "Color de pelo" and "Peinado" sections; a colour and a hairstyle can be previewed and bought
  together because they fill different equipment slots.
- **Performance:** the panel mounts one preview WebGL canvas and disposes it on close; the plaza
  render loop pauses while the creator is open. The preview loop also stops while the document is
  hidden, and `prefers-reduced-motion` holds a still idle pose.

If WebGL or the character GLB is unavailable, the preview falls back to the themed 2D stage instead of
leaving an empty frame.

## Settings panel

The Settings panel contains:

- a language selector (`ES` / `EN`) that changes the locale immediately;
- a **Graphics** block with Low, Medium, High, and Ultra buttons in a labeled group, each using
  `aria-pressed`, plus the localized description;
- a **Graphics engine** block with Automatic (the default), WebGPU and WebGL 2. Automatic uses WebGPU when the device can. A change restarts the 3D
  view behind the loading screen, not the room or the chat;
- a **Your device** block with the engine that is really drawing (and why, when it is not the one asked for), the graphics card, and the
  logical cores, architecture and performance level of the processor when the browser gives them. No browser tells the model of the
  processor. What is missing says "Not available". A button copies these lines; they are not stored or sent;
- a **Graphics adapter** block with Auto, Dedicated GPU, and Integrated GPU buttons in a labeled
  group, each using `aria-pressed`. Auto takes the dedicated card when it can draw the game and the integrated one otherwise; a note that the browser or OS may ignore the request; and a note that
  changing the adapter restarts the 3D view but not the room or chat;
- a read-only controls list for movement, zoom, and chat;
- a camera reset button;
- a read-only connection block with status and latency;
- an about block with the prototype version and the independence notice.

Changing the graphics tier takes effect without a page reload or a room disconnect. Changing the
adapter recreates the 3D view with a new `powerPreference` hint; the 3D view restarts briefly
but the room WebSocket, HUD, chat, tier, appearance, locale, and local/remote positions survive the
remount. Both are persisted in `the-simsis-preferences`; the first-load default is Low when
`navigator.hardwareConcurrency <= 4`, otherwise Medium. The adapter default is `auto`. The tiers
drive DPR, shadow-map size, fog, anisotropy, character distance LOD and count, point lights, and
post-processing. High/Ultra request the higher effects profile but still use the only shipped 1K
HDRI.

> **In this build:** Graphics quality and the avatar look are local preferences, not account data.
> Clearing site data resets them. A dev-only `?debugFps=1` overlay exists for development and is
> compiled out of production.

## Responsive behavior

| Width            | What changes                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1440 × 900       | Full top bar, vertical left navigation, chat above the dock, three dock cards, zoom on the right.                                   |
| 1280 px          | Same hierarchy; visible HUD text remains at least 12 px.                                                                            |
| 1024 px          | Fixed widths shrink; chat narrows; dock stays three across.                                                                         |
| 960 px           | Top bar compresses into two columns; the status chip moves to its own row, latency hides, and navigation becomes a horizontal rail. |
| 820 px           | Top bar and chat tighten; panels become bottom sheets; dock cards shrink.                                                           |
| 600 px and below | Profile compresses, currency labels hide but values remain, utilities become icons, dock meta hides, the hint hides.                |

The stylesheet has breakpoints at 1024, 960, 820, and 600 px. The build targets no horizontal
overflow at 390 × 844 and respects safe-area insets. It is a responsive desktop HUD, not a mobile
control scheme; see [05 — Controls](controls.md).

## Accessibility

- Native modal dialogs with `aria-labelledby` and `aria-describedby`; focus containment and
  restoration come from the browser.
- The chat log is a polite live region; the toast is a polite status region.
- Icon-only controls have i18n-backed accessible names. The fullscreen control switches between
  `hud.fullscreen` and `hud.exitFullscreen` as an action label (no `aria-pressed`) and reports failure
  through the existing polite toast.
- The fullscreen control and every icon button keep a 44 × 44 CSS-pixel target and the 3 px
  focus-visible outline.
- The action menu uses `role="menu"`/`role="menuitem"`, focuses its first action, labels every
  button, and dismisses with Escape or the centre close button. Its tooltips also appear on focus.
- Action and bubble animations respect `prefers-reduced-motion`; bubbles are hidden from assistive
  technology because the chat log announces the same text.
- Panel and dock toggles use `aria-pressed`; the character selector, color swatches, and graphics
  tiers are native buttons with visible selected state, not color-only state.
- Online/away status is textual; color is supplementary.
- Progress bars expose `role="progressbar"` with min/max/now and a label.
- Touch targets are at least 44 × 44 CSS pixels.
- Reduced-motion rules disable HUD motion and mobile backdrop blur; the post-processing values are
  static, so no effect animation needs a separate reduced-motion branch.
- Body and meta text target 4.5:1 contrast on the dark glass; accent controls use a deeper coral
  token that meets the threshold.

## Related sources

- [`Hud.tsx`](../../apps/web/src/ui/Hud.tsx) and the [`hud`](../../apps/web/src/ui/hud) components —
  region composition and controls.
- [`PanelHost.tsx`](../../apps/web/src/ui/panels/PanelHost.tsx) and
  [`PanelShell.tsx`](../../apps/web/src/ui/components/PanelShell.tsx) — panel metadata, sizing, and
  dialog behavior.
- [`AvatarPanel.tsx`](../../apps/web/src/ui/panels/AvatarPanel.tsx) and
  [`AvatarStage.tsx`](../../apps/web/src/ui/illustrations/AvatarStage.tsx) — character selector,
  swatches, hairstyle picker and note, and preview.
- [`SettingsPanel.tsx`](../../apps/web/src/ui/panels/SettingsPanel.tsx) and
  [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) — graphics block and tier
  values.
- [`data.ts`](../../apps/web/src/ui/data.ts) — status mapping, missions, shop items, friends, and
  fixture counts.
- [`TopBar.tsx`](../../apps/web/src/ui/hud/TopBar.tsx) — profile, currency, status, latency, and
  utility controls.
- [`ActionMenu.tsx`](../../apps/web/src/ui/hud/ActionMenu.tsx) — radial menu, icons, tooltips, focus,
  and dismissal.
- [`ZoomControls.tsx`](../../apps/web/src/ui/hud/ZoomControls.tsx) — Wave, zoom, camera reset, and the
  fullscreen action stack.
- [`useFullscreen.ts`](../../apps/web/src/ui/hud/useFullscreen.ts) — standard Fullscreen API adapter,
  `fullscreenchange` external store, and typed result.
- [`sceneContextMenu.ts`](../../apps/web/src/game/systems/sceneContextMenu.ts) — scene-only
  context-menu suppression predicate.
- [`ActionIndicator.tsx`](../../apps/web/src/ui/hud/ActionIndicator.tsx) — the seated armchair badge
  inside the name tag.
- [`SpeechBubbles.tsx`](../../apps/web/src/game/scene/SpeechBubbles.tsx) — chat bubble fade, cap, and
  per-player stacking.
- [`hud.css`](../../apps/web/src/styles/hud.css) and [`panels.css`](../../apps/web/src/styles/panels.css)
  — layout, breakpoints, touch targets, contrast tokens, action-menu/bubble styling, and reduced
  motion.
- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — every HUD label and fixture string.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — approved HUD anatomy and accessibility.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — graphics settings scope.
- [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — Avatar panel and
  hairstyle-note requirements (the note now accompanies the TASK-059 hairstyle picker).
- [TASK-059 character realism spec](../specs/TASK-059-character-realism.md) — hairstyle picker,
  garments and hair cards.
- [TASK-015 fullscreen and context-menu spec](../specs/TASK-015-fullscreen-and-contextmenu.md) —
  approved fullscreen control and scene-only menu scope.
- [TASK-015 evidence](../reviews/TASK-015/evidence.md) — measured focus, fullscreen, locale, and
  viewport checks.

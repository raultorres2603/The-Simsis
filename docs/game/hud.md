# 06 — HUD

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2027-01-01
> **Source of truth:** `apps/web/src/ui/Hud.tsx`, `apps/web/src/ui/panels/AvatarPanel.tsx`, `apps/web/src/ui/panels/SettingsPanel.tsx`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-015-fullscreen-and-contextmenu.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-055-needs-system.md`, `docs/specs/TASK-106-minimal-hud.md`
> **Related code:** `apps/web/src/ui/data.ts`, `apps/web/src/ui/hud/ActionMenu.tsx`, `apps/web/src/ui/panels/MenuPanel.tsx`, `apps/web/src/ui/hud/useFullscreen.ts`, `apps/web/src/game/systems/sceneContextMenu.ts`, `apps/web/src/ui/panels/PanelHost.tsx`, `apps/web/src/game/scene/SpeechBubbles.tsx`, `apps/web/src/game/settings/GraphicsConfig.ts`, `apps/web/src/ui/hud/NeedsRings.tsx`, `apps/web/src/ui/home/ongoingActivities.ts`, `apps/web/src/ui/hud/CareButtons.tsx`

> **Player question:** What does every screen element mean, and when is it live?

> **In this build:** The player sees the world, not the interface (TASK-106). At rest there are five things on the
> screen: the needs, the money, the chat, the gesture and the menu. At home there is a sixth, to edit the flat. Everything else
> shows up when it matters or is in the menu, two presses away at most.

## What is always there

| Element | Where                                            | What it is                                                                            |
| ------- | ------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Needs   | Bottom left                                      | Five icons, each with a ring that empties. No numbers.                                |
| Money   | Top left                                         | The balance in euros. Read-only.                                                      |
| Chat    | Bottom, beside the needs                         | An icon with the number of unread messages.                                           |
| Gesture | Bottom right                                     | Waves.                                                                                |
| Menu    | Top right; on phones, bottom right for the thumb | One button. Its number counts real news: a delivery on its way, and not having a job. |

## What shows up when it matters

| When                                         | What                                                                            | Where                             |
| -------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------- |
| A need is Low, Critical or Empty             | Its icon grows and says its name and its state in words                         | Its own place                     |
| Any need is pressed                          | A card with the five, their values and advice                                   | Over the needs                    |
| Somebody writes                              | The message, for six seconds; the number stays until the chat is opened         | Over the chat icon                |
| Something is going on                        | **One** capsule with its progress and its button, and `+N` for the rest         | Bottom centre                     |
| The character can eat, drink, wake or get up | The button that does it                                                         | Beside the capsule                |
| At home                                      | A button to edit the flat                                                       | Beside the gesture                |
| The connection fails for over 1.5 seconds    | A notice, while it lasts. After an error it has **Reload**                      | Top                               |
| The money changes                            | The amount won or spent, for a moment                                           | Beside the balance                |
| The first three visits                       | How to walk and use things, until the character walks. It is always in Settings | Bottom centre                     |
| A short notice (toast)                       | Its text, with a button to close it                                             | Top; in the editor, under its bar |

The chat and the card of the needs share one place, so opening one closes the other.

### One capsule for what is going on

[`ongoingActivities.ts`](../../apps/web/src/ui/home/ongoingActivities.ts) is the only place where an activity is registered: cooking,
the bathroom, building a piece and the delivery. The one in front is, in this order, what the character is doing, what waits for
the player, what others are doing, and chores. A new activity adds an entry there, and never a new bar on the screen.

## Menu

It opens over the scene with an icon and a name for each place: Home, Character, Work, Shop, Friends, Map, Missions, Notices,
Account and Settings. Below are the gems and, small, zoom in, zoom out, centre the camera and full screen.

- **Character** takes the character to the wardrobe, as [the Avatar panel](#avatar-panel) explains.
- Only what is real has a number: Work while there is no job, and Notices while there is a delivery.
- Closing the menu, or a panel opened from it, gives the focus back to its button.
- **Full screen** follows the real state of the browser. Where it is not available, the button says so and changes nothing.

### Where each thing went

| Before TASK-106                                      | Now                                                     | Presses |
| ---------------------------------------------------- | ------------------------------------------------------- | ------- |
| Profile chip, avatar card                            | Menu → Character                                        | 2       |
| Level, XP, prototype badge                           | Removed: they were not real. The version is in Settings | –       |
| Coins                                                | Top left                                                | 0       |
| Gems                                                 | Menu, Shop and Work                                     | 1       |
| Connection state                                     | A notice when it fails; Menu → Settings                 | 0 / 2   |
| Players online, latency                              | Menu → Settings                                         | 2       |
| Notifications bell                                   | Menu → Notices                                          | 2       |
| Messages button                                      | Chat icon, or `Enter`                                   | 1       |
| Settings gear, account                               | Menu → Settings, Menu → Account                         | 2       |
| Missions, work, friends, shop, map (left column)     | Menu                                                    | 2       |
| Home card, neighborhood card                         | Menu → Home, Menu → Map                                 | 2       |
| Needs panel, and its expanded view                   | The rings; press one                                    | 0 / 1   |
| Eat, Drink, Wake up, Stay up                         | Beside the capsule, while they can be used              | 1       |
| Get up from a seat (any click or key)                | The same, and a button                                  | 1       |
| Wave                                                 | Bottom right                                            | 1       |
| Zoom in, zoom out                                    | Wheel, two fingers, `+` and `-`; Menu                   | 0 / 2   |
| Centre the camera, full screen                       | Menu                                                    | 2       |
| Edit the flat                                        | Beside the gesture, at home; Menu → Home                | 1       |
| Inner walls button                                   | Menu → Home, and the bar of the home editor             | 3, or 2 |
| Bars of the kitchen, bathroom, delivery and assembly | The capsule, and `+N`                                   | 0 / 1   |
| Key hint                                             | The first three visits; Menu → Settings                 | 0 / 2   |

Inner walls has three options on the Home panel: two presses get to them and the third chooses.

### Connection

| Room state     | Notice                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------- |
| `online`       | None.                                                                                    |
| `connecting`   | `chat.connection.connecting`, if it takes over 1.5 seconds                               |
| `offline`      | `connection.offline`                                                                     |
| `reconnecting` | `connection.reconnecting`                                                                |
| `error`        | `chat.notice.full` when the room is full; otherwise `connection.error`. Both with Reload |

Settings always shows the state, the players and the latency.

## Needs (TASK-055)

- Bands: Normal above 50, Low 25–50, Critical below 25, Empty at 0. The state is always written when it is not Normal, never only a colour.
- Each icon is a button whose name has the value and the state ("Hunger: 38 of 100, Low"). In the card each bar is a `role="meter"`.
- A polite live region announces a need that becomes Critical or Empty.
- Between server updates the values are smoothed locally and repainted every two seconds, never per frame. Offline they freeze. If
  the server cannot provide them, the HUD says so.
- **Eat** and **Drink** are not shown offline, in bed, while a dish is served or while the last bite waits for the server.

## Action menu

Right-clicking a seat, a bed, a cooked dish, a dirty plate, a toilet, a shower or a bathtub opens a radial popover at the click position. `menuOptions.ts` says what
is in it:

- The overlay is full-screen so a backdrop click closes it; the radial cluster is clamped 112 px from
  the sides and 200 px from the top and the bottom, so it is never over the icons of the HUD; a name near a side moves inwards.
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

**Work** in the menu opens the panel. It has a badge while the character has no job. The gems are at the top.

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

**Home** in the menu opens it.

- The first card shows the address, the size and the rent. **Go inside** takes you to your flat from anywhere and
  **Go to my street** to your building's door; the one for the place you are in is disabled.
- The list shows the five flats of each building on your street with the name of who lives there, or **Vacant**.
- **Inner walls** (TASK-074) has three options: **Skirting only**, **Half walls** (the first one) and **Full**. In the
  home editor, a button with a brick wall goes to the next one, and a notice says which. The choice is saved in
  the account.
- **Edit the flat** (TASK-076) opens the home editor. It only works inside the flat, where a button with a sofa beside
  the gesture does the same.

## Home editor (TASK-076)

It takes the place of the usual HUD while it is open. See [the rules](systems.md#the-home-editor-task-076).

- **Top bar:** balance, inner walls, undo, redo, **Discard** (it asks first), **Save changes** and what the changes cost.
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

While something is on order, the capsule at home says where the workers are: on their way, at the door, or
how many pieces are ready. At the door it has a button, **Open the door**, that does the same as the sign over the front
door in the scene; the sign cannot be reached with the keyboard, the button can. A notice says when they arrive and when everything
is ready, wherever you are, and **Notifications** has a line about them. In the editor, **At home** marks what is still to be delivered.

## Furniture assembly (TASK-084)

- **On the ticket** of the editor, **Assembly service** has a checkbox with its price for each piece that comes in parts. Pieces that
  repeat are numbered. The total changes as you tick.
- **At home** the capsule says how many boxes there are, with **See boxes**. The list says the steps and the time left of each one, with
  **Assemble** or **Keep assembling**, and **Send for a worker** with its price. A right click on a box in the scene opens the same list.
- **While you build** the capsule has the name of the piece, the step and **Stop**. A notice says when the piece can be used.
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
- **While cooking,** the capsule has the dish, the step and **Stop**. It also offers to go on with a dish left half
  done, to serve or store the one on the worktop, and to wash the dirty plates, one thing at a time.
- **Use the furniture** in the Home panel has the wardrobe, the fridge, the nearest toilet and the nearest shower or bathtub. Seats and the bed are only used from the scene.

## Bathroom (TASK-091)

At home, in the capsule:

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

It opens only at a [wardrobe](systems.md#the-wardrobe-task-087). **Character** in the menu takes the character to it.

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
- a controls list for movement, zoom, and chat;
- a camera reset button;
- a read-only connection block with the status, the players online and the latency;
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

| Size                             | What changes                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Over 1180 px wide                | Needs and chat, capsule, and gesture share one row at the bottom.                                               |
| 1180 px and below                | The capsule goes to a row of its own, over the needs.                                                           |
| 820 px and below, or 500 px high | The menu comes down to the bottom right, under the gesture. Panels, and the menu on narrow screens, are sheets. |
| 500 px high and below            | Notices go to the right of the money. With the keyboard open, only the chat stays.                              |
| Under 360 px                     | The chat icon joins the needs, so that low ones fit two in a row.                                               |

What is at the bottom is one grid, so nothing there can be over anything else; a card that does not fit gets shorter and scrolls.
The chat stays over the keyboard of the phone, and opening it with a finger does not bring the keyboard up until the field is
touched. It respects the safe areas. At rest the HUD takes 1.6 % of the screen at 1440 × 900 and 6.2 % at 390 × 844; the
[interaction check](../../scripts/browser-interaction-check.mjs) fails over 4 % and 10 %.

## Accessibility

- Native modal dialogs with `aria-labelledby` and `aria-describedby`; focus containment and
  restoration come from the browser.
- The chat log is a polite live region; the toast is a polite status region.
- Icon-only controls have i18n-backed accessible names, and a label on hover and focus. In the menu the name is always written.
- Shortcuts do nothing while the player types or a panel is open.
  The fullscreen control switches between
  `hud.fullscreen` and `hud.exitFullscreen` as an action label (no `aria-pressed`) and reports failure
  through the existing polite toast.
- The fullscreen control and every icon button keep a 44 × 44 CSS-pixel target and the 3 px
  focus-visible outline.
- The action menu uses `role="menu"`/`role="menuitem"`, focuses its first action, labels every
  button, and dismisses with Escape or the centre close button. Its tooltips also appear on focus.
- Action and bubble animations respect `prefers-reduced-motion`; bubbles are hidden from assistive
  technology because the chat log announces the same text.
- The chat and the needs use `aria-expanded`; the character selector, color swatches, and graphics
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
- [`data.ts`](../../apps/web/src/ui/data.ts) — status mapping, missions, shop items and friends.
- [`MenuPanel.tsx`](../../apps/web/src/ui/panels/MenuPanel.tsx) and
  [`ongoingActivities.ts`](../../apps/web/src/ui/home/ongoingActivities.ts) — the menu, and what is going on.
- [`ActionMenu.tsx`](../../apps/web/src/ui/hud/ActionMenu.tsx) — radial menu, icons, tooltips, focus,
  and dismissal.
- [`CameraTools.tsx`](../../apps/web/src/ui/hud/CameraTools.tsx) — zoom, camera reset and fullscreen in the menu.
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
- [TASK-106 minimal HUD spec](../specs/TASK-106-minimal-hud.md) — the current HUD.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — the first HUD anatomy and accessibility.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — graphics settings scope.
- [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — Avatar panel and
  hairstyle-note requirements (the note now accompanies the TASK-059 hairstyle picker).
- [TASK-059 character realism spec](../specs/TASK-059-character-realism.md) — hairstyle picker,
  garments and hair cards.
- [TASK-015 fullscreen and context-menu spec](../specs/TASK-015-fullscreen-and-contextmenu.md) —
  approved fullscreen control and scene-only menu scope.
- [TASK-015 evidence](../reviews/TASK-015/evidence.md) — measured focus, fullscreen, locale, and
  viewport checks.

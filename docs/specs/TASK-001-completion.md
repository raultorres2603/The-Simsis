## 1. Title and task ID

- **Title:** TASK-001 completion — Project foundation and playable plaza prototype
- **Task ID:** TASK-001
- **Spec path:** `docs/specs/TASK-001-completion.md`
- **Status:** READY for implementation
- **Slices:** A (web integration and 3D scene), B (HUD, panels, illustrations, CSS), C (repository completion and Podman full-stack)
- **Inspected state:** working tree on 2026-12-04. Dependencies are not installed and no quality command has been run.

This specification completes the existing partial scaffold. It does not replace the architecture handbook and does not authorize deployment, authentication, real economy, or production hardening.

## 2. Context

The repository already contains:

- pnpm workspace manifests, Turborepo configuration, strict TypeScript base config, ESLint and Prettier config.
- `apps/web` with React entry point, Zustand stores, room client, movement/camera systems, procedural textures, and 3D scene components for ground, fountain, café, residence, house, playground, nature, street furniture, distant neighborhood, NPCs, local avatar, and remote avatars.
- `apps/api` with a Cloudflare Worker health endpoint and prototype instance/matchmaking endpoints.
- `apps/game-server` with a Cloudflare Worker and `PlazaRoom` Durable Object using the WebSocket hibernation API, shared validation, shared movement rules, room capacity, chat cooldown, and compact JSON messages.
- `packages/game-config` with world colliders, movement rules, gameplay constants, avatar palettes, and complete Spanish/English HUD dictionaries.
- `packages/game-types` with the room protocol contracts.
- `packages/validation` with Zod schemas for client/server messages.
- `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, the art reference image, and `docs/tasks/TASK-001.md`.

The following are missing or unverified:

- `apps/web/src/App.tsx`, `apps/web/src/game/GameCanvas.tsx`, `apps/web/src/game/scene/PlazaScene.tsx`.
- Every file under `apps/web/src/ui/**` and `apps/web/src/styles/**`. The directories exist but are empty.
- Root `README.md`, `AGENTS.md`, `compose.yaml`, `Containerfile`, `.containerignore`, `.github/workflows/ci.yml`, and `supabase/migrations/*.sql`.
- A local database container, a one-shot migration/bootstrap service, and the local-only auth shim needed to apply the Supabase-style migration without production Auth.
- `supabase/local/**`, `supabase/Containerfile`, and `scripts/container-smoke.mjs`.
- A lockfile and installed dependencies.

The inspection environment has Podman `6.2.0` running rootless and a `podman compose` provider (Docker Compose `v5.6.0`). The `node:24.23.0-alpine` and `postgres:17.6-alpine` registry manifests resolve. The full stack has not been built or run yet.

Defects found during inspection that must be corrected:

1. `packages/game-config/src/world.test.ts` imports `../world`; the file is in the same directory and must import `./world`.
2. `packages/validation/src/index.test.ts` imports `../index`; the file is in the same directory and must import `./index`.
3. The existing world “slide” test uses `{ x: -6.5, z: 2 }`, which is not actually blocked on the x axis, so the assertion contradicts `moveWithCollision`. The test must use a point adjacent to a real collider and assert a genuinely blocked axis.
4. `apps/web` declares `"test": "vitest run"` but contains no test files. Vitest exits non-zero when no tests are found. Add a small DOM-free test rather than weakening the script with `--passWithNoTests`.
5. `.agents/skills/**` contains third-party skill assets. `eslint .` and `prettier --check .` currently traverse them because neither config ignores `.agents`. This will fail the quality gate.
6. `apps/web/src/game/scene/Characters.tsx` hardcodes a Spanish NPC speech bubble and the English fallback name `Player`. Scene copy must not bypass i18n.
7. `apps/web/index.html` has a static Spanish title and language; the app must synchronize both with the active locale at runtime.
8. `docs/tasks/TASK-001.md` references `docs/specs/TASK-002-hud-panels.md`, which does not exist. This completion spec defines the HUD from the existing i18n dictionary and the art direction.

The room path is intentionally guest-only. There is no authentication, account ownership, persistent identity, or production-grade admission control. The prototype must describe itself that way.

## 3. Goal

Finish TASK-001 so that a clean checkout runs the complete bundle — web frontend, API Worker, game-server Durable Object, and database — with only Podman and a Compose provider, and also passes formatting, lint, type checking, tests, and production builds either on the host or inside the container stack. The stack must render the procedural isometric plaza at the approved art direction, expose the full Spanish-first HUD shell with all eight panels, and allow two browser tabs to join the plaza room, see each other move, and exchange chat through the Durable Object. The database migration and RLS policies must apply through a one-shot bootstrap service.

The result is a local prototype foundation, not a production deployment and not a claim of security or capacity.

## 4. Functional requirements

### 4.1 Cross-slice invariants

- **No architecture changes.** Keep React, TypeScript, Vite, Three.js, React Three Fiber, Cloudflare Workers, Durable Objects, and Supabase. Do not add Redis, Colyseus, Oracle Cloud, a Node game server, or a paid service.
- **No new application dependencies.** Use the dependencies already declared in the workspace. `lucide-react`, `@fontsource-variable/fredoka`, and `@fontsource-variable/nunito` are already available for the HUD.
- **Preserve the store contract.** `PanelId`, `ChatEntry`, `LocalPosition`, and every field/action in `apps/web/src/state/useGameStore.ts` remain as they are. Do not add a second UI store. If a field is genuinely missing, stop and return the decision to the Specifier.
- **Preserve the room protocol.** No new WebSocket message types and no changes to `packages/game-types`. UI-only actions must not be sent over the socket.
- **All user-facing copy goes through i18n.** Use `useTranslation()` and the keys in `packages/game-config/src/i18n.ts`. Spanish is the default; English must remain complete. Proper nouns, emoji, numeric values, locale codes (`ES`, `EN`), and the environmental café sign are exempt.
- **Server authority.** Positions, room admission, chat rate limits, name/appearance validation, and future economy data remain server-validated. HUD fixtures are illustrative only and must not mutate economy, inventory, ownership, rewards, or mission progress.
- **Performance.** No per-frame React state for world positions. High-frequency values stay in refs, mutable runtime maps, or `useFrame`; React store updates are UI events or throttled samples. No React state write inside any `useFrame` loop except the existing throttled minimap sample in `Characters.tsx`.
- **Art direction.** Use the palette, typography, panel anatomy, and lighting described in `docs/art-direction.md`. Do not copy protected assets or another game's UI. HUD illustrations are original inline SVG/CSS.
- **Full Podman stack.** Web, API, game-server, database, one-shot migration/bootstrap, and container test jobs must run from a clean checkout with Podman plus a Compose provider. Docker Desktop, host Node, host pnpm, host PostgreSQL, and host Wrangler are not required for the container path.
- **Production/local database boundary.** The production migration is written against Supabase's real `auth` schema. The local database is a pinned plain-Postgres container bootstrapped by a clearly marked shim under `supabase/local/`, outside `supabase/migrations/`. The shim must never be deployed or mistaken for production Auth.
- **English artifacts.** Source identifiers, comments, tests, docs, and this spec are English. In-game copy is localized.

### 4.2 Slice A — Web integration and 3D scene assembly

#### Files

| Action | File                                       | Owner |
| ------ | ------------------------------------------ | ----- |
| Create | `apps/web/src/App.tsx`                     | A     |
| Create | `apps/web/src/game/GameCanvas.tsx`         | A     |
| Create | `apps/web/src/game/scene/PlazaScene.tsx`   | A     |
| Modify | `apps/web/src/game/systems/useKeyboard.ts` | A     |
| Modify | `apps/web/src/game/scene/Characters.tsx`   | A     |
| Modify | `apps/web/src/net/roomClient.ts`           | A     |

Do not edit `apps/web/src/ui/**`, `apps/web/src/styles/**`, `apps/web/src/main.tsx`, or any package/worker file in this slice.

#### FR-A1 — Application shell

`App.tsx` must export the named function `App` because `apps/web/src/main.tsx` imports `{ App }`.

It must:

- call `useRoomConnection()` exactly once at the application level, not inside the canvas or a panel;
- subscribe only to `locale` from the game store;
- synchronize `document.documentElement.lang` with the locale (`es` or `en`);
- set `document.title` from `brand.name` and `brand.area` in the active locale;
- render `<div className="app-root"><div className="scene-layer" aria-hidden="true"><GameCanvas /></div><Hud /></div>`;
- import `Hud` from `./ui/Hud` (named export) and render it with no props;
- render no local UI copy and no extra layout.

The `.app-root`, `.scene-layer`, and `.hud-layer` class names are the contract with Slice B. The scene layer is presentational for assistive technology; the HUD is the accessible control surface.

#### FR-A2 — Canvas configuration

`GameCanvas.tsx` must export the named function `GameCanvas`. It renders one React Three Fiber `Canvas` with:

- `orthographic` camera;
- initial camera position `[23, 27, 23]`, initial zoom around `48`, `near` `0.1`, `far` `200`; `CameraRig` owns the final size-aware zoom;
- `shadows="soft"`;
- `dpr={[1, 1.75]}` to cap mobile pixel cost;
- antialiasing enabled and `powerPreference: 'high-performance'`;
- a sky background color of `#cfe6f3` and matching fog with approximately `near 55`, `far 115` so only the procedural distant edge fades and the plaza is not washed out;
- a `Suspense` boundary with `null` fallback around `PlazaScene`;
- class `scene-canvas` on the canvas surface and no React state.

Do not add post-processing, environment maps, physics, or asset loaders.

#### FR-A3 — Scene composition

`PlazaScene.tsx` must export the named function `PlazaScene` and compose the existing scene without changing world coordinates or colliders:

`Lighting`, `Ground`, `DistantScene`, `Fountain`, `Cafe`, `Residence`, `House`, `Playground`, `Nature`, `StreetFurniture`, `Npcs`, `PlayerAvatar`, `RemoteAvatars`, `CameraRig`.

`CameraRig` and both avatar components must remain inside the canvas. The scene must render correctly before and after a room connection; offline mode shows NPCs and the local avatar only.

#### FR-A4 — Movement input gating

`useKeyboard.ts` must:

- continue to ignore movement keys when the event target is an input, textarea, select, or contenteditable element;
- ignore movement when any panel is open (`useGameStore.getState().panel !== null`);
- subscribe to the panel-open boolean and reset all four movement flags when a panel opens, so a key held at the moment of opening cannot keep the avatar moving;
- keep using refs for key state; no per-keystroke React state.

The hook may re-render `PlayerAvatar` when the panel opens or closes, but not while moving.

#### FR-A5 — Scene copy and fallbacks

- In `Characters.tsx`, replace the hardcoded `'¡Hola!'` NPC bubble with an emoji or another non-linguistic marker. Keep `😎` and `☕`.
- Replace the `name || 'Player'` fallback with `DEFAULT_PLAYER_NAME` imported from `@the-simsis/game-config`.
- Do not add NPC dialogue that is not localized.
- Keep all NPC positions, appearances, and scales unchanged.

#### FR-A6 — Game server URL robustness

In `roomClient.ts`, normalize `GAME_SERVER_URL` by trimming whitespace and removing trailing slashes before building `${GAME_SERVER_URL}/rooms/${ROOM_ID}`. Do not change reconnection, join, chat, ping, or message-handling behavior. Do not add a local echo path here; local chat echo belongs to the HUD.

#### Slice A contracts

```ts
export function App(): React.ReactNode;
export function GameCanvas(): React.ReactNode;
export function PlazaScene(): React.ReactNode;
```

| Concern       | Requirement                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Store hooks   | `App` uses `locale` only; scene components keep their existing selectors; `useKeyboard` reads `panel`                                        |
| i18n keys     | `brand.name`, `brand.area` for the document title; no new scene copy                                                                         |
| Responsive    | Canvas fills the viewport; R3F resizes itself; existing `CameraRig` base zoom switches at 720px width                                        |
| Accessibility | All interactive controls are in the HUD; the canvas must not trap focus; keep global movement disabled while a panel or text field is active |
| Verification  | Web typecheck after Slice B exists, dev-stack smoke test, manual scene and movement check                                                    |

### 4.3 Slice B — HUD shell, panels, illustrations, CSS

#### Files

| Action | File                                                 |
| ------ | ---------------------------------------------------- |
| Create | `apps/web/src/ui/Hud.tsx`                            |
| Create | `apps/web/src/ui/data.ts`                            |
| Create | `apps/web/src/ui/data.test.ts`                       |
| Create | `apps/web/src/ui/components/AvatarPortrait.tsx`      |
| Create | `apps/web/src/ui/components/IconButton.tsx`          |
| Create | `apps/web/src/ui/components/PanelShell.tsx`          |
| Create | `apps/web/src/ui/components/ProgressBar.tsx`         |
| Create | `apps/web/src/ui/illustrations/AvatarStage.tsx`      |
| Create | `apps/web/src/ui/illustrations/HomeIllustration.tsx` |
| Create | `apps/web/src/ui/illustrations/NeighborhoodMap.tsx`  |
| Create | `apps/web/src/ui/hud/TopBar.tsx`                     |
| Create | `apps/web/src/ui/hud/LeftNav.tsx`                    |
| Create | `apps/web/src/ui/hud/ChatDock.tsx`                   |
| Create | `apps/web/src/ui/hud/BottomDock.tsx`                 |
| Create | `apps/web/src/ui/hud/ZoomControls.tsx`               |
| Create | `apps/web/src/ui/hud/Toast.tsx`                      |
| Create | `apps/web/src/ui/panels/PanelHost.tsx`               |
| Create | `apps/web/src/ui/panels/MissionsPanel.tsx`           |
| Create | `apps/web/src/ui/panels/FriendsPanel.tsx`            |
| Create | `apps/web/src/ui/panels/ShopPanel.tsx`               |
| Create | `apps/web/src/ui/panels/MapPanel.tsx`                |
| Create | `apps/web/src/ui/panels/HomePanel.tsx`               |
| Create | `apps/web/src/ui/panels/AvatarPanel.tsx`             |
| Create | `apps/web/src/ui/panels/SettingsPanel.tsx`           |
| Create | `apps/web/src/ui/panels/NotificationsPanel.tsx`      |
| Create | `apps/web/src/styles/base.css`                       |
| Create | `apps/web/src/styles/hud.css`                        |
| Create | `apps/web/src/styles/panels.css`                     |

Do not edit `App.tsx`, `GameCanvas.tsx`, `PlazaScene.tsx`, `main.tsx`, scene components, store files, net files, package manifests, or root files in this slice.

#### FR-B1 — HUD composition

`Hud.tsx` must export the named function `Hud` with no props. It renders one `.hud-layer` container with `data-ui-layer` and `pointer-events: none` by default, containing:

`TopBar`, `LeftNav`, `ChatDock`, `BottomDock`, `ZoomControls`, `Toast`, `PanelHost`.

Interactive regions explicitly restore `pointer-events: auto`. The HUD layer must sit above the R3F `Html` overlays; use `z-index: 100` for the HUD against the scene's `z-index: 0`, and rely on the native dialog top layer for panels. `Hud` itself must not subscribe to the whole game store.

#### FR-B2 — Top bar

Contents, left to right:

- Profile chip as a button opening the `avatar` panel: circular `AvatarPortrait` from the saved appearance, player name, `profile.level` with the level value from `PROFILE_XP`, XP bar and `profile.xp` with `PROFILE_XP.current` / `PROFILE_XP.total`, and a small `brand.demo` badge.
- Currency chips for `PROFILE_COINS` and `PROFILE_GEMS`: coin and gem icons, visible `top.coins` / `top.gems` labels, and values formatted with `Intl.NumberFormat(locale)`.
- Utility area: connection/status chip, latency when available, `top.notifications` bell with a static “3” badge, `top.messages` mail button that toggles chat, and `top.settings` gear button that opens settings.

Status mapping:

- `offline` → `chat.connection.offline`;
- `connecting` → `chat.connection.connecting`;
- `online` → `top.online` with the number of room players;
- `reconnecting` → `chat.connection.reconnecting`;
- `error` → `chat.connection.full` when `lastError === 'room-full'`, otherwise `chat.connection.error`.

Show `top.latency` only when online and `latencyMs` is not null, rounded to whole milliseconds.

Do not add purchase buttons or “add currency” controls.

#### FR-B3 — Left navigation

Vertical stack with four buttons in this order: missions, friends, shop, map. Each button uses the corresponding `nav.*` key, an icon, a visible label, and `aria-pressed` when its panel is open. Missions shows a static badge of `3`. Map opens the same map panel as the dock card.

#### FR-B4 — Chat dock

The chat is lower-left above the dock. It uses `chat.title` and `chat.subtitle`, a status chip using the same mapping as the top bar, and `chat.connection.*` keys.

Behavior:

- Render `chatOpen`. When closed, the dock is absent and the top-bar mail button is the reopen control.
- Message list is a scrollable log with `role="log"` and `aria-live="polite"`. Self entries show `chat.you`; other entries show the author; system entries use the system style.
- Define local/demo mode as room status `offline`, `connecting`, or `reconnecting`. In local/demo mode with no stored messages, render a static three-line demo transcript using `chat.seed.basket` (Laura), `chat.seed.dale` (Carlos), and `chat.seed.house` (Marta). This transcript is not stored and disappears when a real message exists.
- When online (or in the room-full error state) with no messages, show `chat.empty`.
- In local/demo mode, show `chat.notice.local` as a compact banner.
- Composer is a form with a single-line input, `chat.placeholder`, `maxLength` `ROOM_LIMITS.maxChatLength`, and a send button labelled `chat.send`. Enter submits. Empty/whitespace input is ignored.
- On submit, trim the text and call `roomClient.sendChat(text)`.
  - If it returns `true`, do not append locally; the server broadcast is the single source of truth.
  - If it returns `false` and the room is in local/demo mode, append a local self entry via `appendChat` so the demo remains usable.
  - If it returns `false` while online or in the room-full error state, show `chat.sendFailed` via `showToast`.
- Clear the input after submit. Scroll to the newest entry after messages change.
- `chat.rateLimited` is shown by the existing room client as a toast. Do not duplicate it.
- No chat persistence, moderation, links, or HTML rendering. React escaping is sufficient; never use `dangerouslySetInnerHTML`.

An emoji picker is optional and not required for acceptance.

#### FR-B5 — Bottom dock

Three cards along the bottom:

1. `dock.home.title` / `dock.home.meta` → `home` panel.
2. `dock.avatar.title` / `dock.avatar.meta` with `{count}` equal to the sum of `AVATAR_OPTION_COUNTS` (36) → `avatar` panel.
3. `dock.map.title` / `dock.map.meta` with `{count}` equal to five demo neighbors plus any connected players other than self → `map` panel.

Each card is a button with an original illustration or portrait thumbnail, the title, and the meta line. `dock.open` is the visually hidden action text or accessible suffix. The dock must not subscribe to `localPosition`.

#### FR-B6 — Zoom controls and toast

- Zoom controls: vertical buttons for `hud.zoomIn`, `hud.zoomOut`, and `hud.resetView`. Zoom buttons call `nudgeZoom(±0.12)`; reset calls `resetCamera()`.
- A persistent `hud.hint` pill states the keyboard and zoom controls. Hide it below 600px.
- Toast: `role="status"`, `aria-live="polite"`, auto-dismissed by the store. If it is made clickable to dismiss, use a real button with an accessible label (`panel.close`); otherwise leave it non-interactive. Render no toast when `toast` is null.

#### FR-B7 — Panel host and shell

`PanelHost` subscribes to `panel`. When a panel is active, it renders one native `<dialog>` through `PanelShell`. Only one panel can exist at a time.

`PanelShell` contract:

```ts
export interface PanelShellProps {
  title: string;
  subtitle?: string;
  size?: 'default' | 'wide';
  children: React.ReactNode;
  footer?: React.ReactNode;
}
```

Requirements:

- Call `showModal()` after mount; do not use the non-modal `open` attribute.
- Title uses `aria-labelledby`; subtitle uses `aria-describedby`.
- Close button uses `panel.close`.
- All close paths (close button, backdrop, and Escape) must first call `dialog.close()`; the dialog's `close` event then calls `closePanel()` exactly once. Do not prevent the native cancel/close path, because doing so can break native focus restoration.
- `PanelShell` exposes the same close function through a small React context so in-panel actions such as avatar save close through the dialog instead of unmounting it directly.
- Clicking the backdrop or the dialog's empty area calls that close function; clicks inside the inner surface do not.
- Native modal focus containment and focus restoration are required; do not implement a custom fragile trap.
- Body scroll is locked by the modal; the 3D canvas keeps rendering behind the translucent backdrop.
- Desktop: centered sheet, maximum width about 920px (`wide` may reach 1040px), maximum height about 78vh, 24px radius.
- Mobile: bottom sheet, full width, maximum height about 88dvh, top corners rounded.

`PANEL_META` maps each `PanelId` to its title/subtitle keys:

| Panel         | Title                 | Subtitle                 |
| ------------- | --------------------- | ------------------------ |
| missions      | `missions.title`      | `missions.subtitle`      |
| friends       | `friends.title`       | `friends.subtitle`       |
| shop          | `shop.title`          | `shop.subtitle`          |
| map           | `map.title`           | `map.subtitle`           |
| home          | `home.title`          | `home.subtitle`          |
| avatar        | `avatar.title`        | `avatar.subtitle`        |
| settings      | `settings.title`      | none                     |
| notifications | `notifications.title` | `notifications.subtitle` |

Use `size="wide"` for avatar, map, shop, and home; use the default size for missions, friends, settings, and notifications.

#### FR-B8 — Panel behaviour

All panels are UI prototypes. None may call the API or WebSocket except chat.

**Missions.** Three cards from `data.ts` using `missions.greet.*`, `missions.garden.*`, and `missions.coffee.*`; progress bars with `missions.progress`; reward chips using `missions.rewardCoins`, `missions.rewardXp`, and `missions.rewardGem`; a disabled `missions.claim` button with a visible `panel.comingSoon` badge. No claim state, currency, XP, or mission mutation.

**Friends.** Header count `friends.status.online` equal to the number of rows currently marked online (connected players plus online demo neighbors, excluding self); merge connected room players (excluding self) with five demo neighbors from `data.ts`. Each row shows `AvatarPortrait`, name, location key (`friends.location.plaza`, `.cafe`, `.home`), and a textual status (`commons.online` / `commons.away`), not color alone. Invite button toggles a local-only “invited” state, changes its label to `friends.invited`, and shows `toast.invite` with the name. It sends nothing and persists nothing.

**Shop.** Three tab buttons using `shop.tab.clothing`, `shop.tab.furniture`, `shop.tab.accessories`; six items using the existing `shop.item.*` keys; `shop.owned` badges for the owned demo items. No prices, purchase buttons, or inventory mutation. Always show `shop.soon` as the footer notice.

**Map.** `NeighborhoodMap` shows the plaza, café, park, and home with labels `map.plaza`, `map.cafe`, `map.park`, `map.home`. Plaza is current (`map.current`). The player dot is computed from `localPosition` and clamped inside the plaza area; label it `map.you`. Other locations are disabled controls with `map.soon` as the notice. No instance travel.

**Home.** `HomeIllustration` with three local room tabs using `home.room.living`, `home.room.kitchen`, `home.room.bedroom`; `home.light` chip; `home.edit` disabled button and `home.soon` notice. No furniture placement or persistence.

**Avatar.** Use a local draft initialized from the saved appearance and player name. The panel shows an `AvatarStage` preview using the draft, a name input labelled `avatar.name` (2–20 characters), and six option groups:
`avatar.skin` (`SKIN_TONES`), `avatar.hair` (`HAIR_STYLE_LABELS`), `avatar.hairColor` (`HAIR_COLORS`), `avatar.top` (`TOP_COLORS`), `avatar.bottom` (`BOTTOM_COLORS`), `avatar.shoes` (`SHOE_COLORS`).
Swatches are buttons with `aria-pressed` and a visible selection ring, not color alone. Hair styles are labelled buttons. `avatar.preview` labels the preview. `avatar.reset` resets the draft to `DEFAULT_APPEARANCE`. `avatar.save` is disabled when the trimmed name is shorter than 2 characters; on save it calls `setPlayerName(trimmed)`, `updateAppearance(draft)`, shows `avatar.saved`, and closes through the panel-close context. Closing without saving discards the draft; the dock portrait and 3D avatar continue to show the saved appearance.

**Settings.** `settings.language` group with `ES` and `EN` buttons (`aria-pressed`, `lang` attribute) calling `setLocale`. Controls list using `settings.controls.move`, `settings.controls.zoom`, `settings.controls.chat`. Camera block with `settings.resetCamera`. Connection block with `settings.connection`, status, and latency. About block with `settings.about` and `settings.legal`.

**Notifications.** Three read-only cards using the `notifications.gift.*`, `notifications.event.*`, and `notifications.mission.*` title/body keys. No actions.

#### FR-B9 — Original illustrations

- `AvatarPortrait`: small circular SVG head-and-shoulders portrait driven by skin, hair style, hair color, and top color. Decorative (`aria-hidden`, `focusable="false"`).
- `AvatarStage`: full-body stylized SVG using skin, hair, top, bottom, and shoe colors. Original design, not traced from the reference.
- `HomeIllustration`: original cutaway room illustration with living, kitchen, and bedroom variants, using the approved warm palette.
- `NeighborhoodMap`: schematic SVG map with roads, plaza, café, park, home, and player dot.

All SVG gradient/clip IDs must be unique per instance, for example with React `useId`. No external images, GLB copies, logos, or traced protected assets.

#### FR-B10 — HUD data and test

`data.ts` must remain DOM-free and React-free so Vitest can run it in the Node environment. It exports:

- `MISSIONS`: three entries with `titleKey`, `detailKey`, `current`, `total`, and reward values (coins, XP, or gems). Suggested values: greet 2/3 (+120 coins, +80 XP), garden 1/1 (+90 coins, +60 XP), coffee 0/1 (+1 gem, +40 XP).
- `SHOP_ITEMS`: six entries mapping the existing item name keys to `clothing` (hoodie, sneakers), `furniture` (plant, lamp), and `accessories` (cap, bag), plus owned flags (hoodie, plant, and cap are owned) and a purely presentational icon identifier.
- `FRIEND_FIXTURES`: five neighbor entries matching the scene NPC names/appearances without importing scene code: Laura (plaza, online), Carlos (plaza, online), Marta (café, away), Sofía (home, away), and Diego (plaza, online).
- `MISSION_BADGE_COUNT = 3`, `UNLOCKED_STYLE_COUNT` equal to the sum of `AVATAR_OPTION_COUNTS`, and `NOTIFICATION_COUNT = 3`.

`data.test.ts` must verify in Node that:

- mission titles/details resolve in both `translations.es` and `translations.en`;
- shop item names and friend location keys resolve in both locales;
- there are three missions, six shop items covering all three categories, five friend fixtures, and a positive unlocked-style count.

Do not add jsdom, Testing Library, or Playwright for this task.

#### Slice B store hooks

| Component                | Store reads                                        | Store actions                                                                           |
| ------------------------ | -------------------------------------------------- | --------------------------------------------------------------------------------------- |
| TopBar                   | `playerName`, `appearance`, `panel`                | `openPanel`, `toggleChat`                                                               |
| LeftNav                  | `panel`                                            | `openPanel`                                                                             |
| ChatDock                 | `chatMessages`, `chatOpen`, `playerName`           | `appendChat`, `showToast`, `toggleChat`                                                 |
| BottomDock               | saved `appearance`                                 | `openPanel`                                                                             |
| ZoomControls             | none                                               | `nudgeZoom`, `resetCamera`                                                              |
| Toast                    | `toast`                                            | `dismissToast`                                                                          |
| PanelHost                | `panel`                                            | `closePanel`                                                                            |
| FriendsPanel             | room `players`, `selfId`                           | `showToast`                                                                             |
| MapPanel                 | `localPosition`                                    | none                                                                                    |
| AvatarPanel              | `appearance`, `playerName`                         | `setPlayerName`, `updateAppearance`, `showToast`; close through the panel-close context |
| SettingsPanel            | `locale`                                           | `setLocale`, `resetCamera`                                                              |
| ChatDock/TopBar/Settings | room `status`, `players`, `latencyMs`, `lastError` | none                                                                                    |

Rules:

- Never call `useGameStore()` without a selector.
- Never subscribe to `localPosition` outside `MapPanel`.
- `ChatDock` is the only UI component that imports `roomClient` and only for `sendChat`.
- `useTranslation()` is the only path for user-facing copy.

#### Slice B i18n key map

| Area           | Keys                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brand/title    | `brand.name`, `brand.area`, `brand.demo`                                                                                                                                                                                          |
| Profile        | `profile.level`, `profile.xp`                                                                                                                                                                                                     |
| Currencies     | `top.coins`, `top.gems`                                                                                                                                                                                                           |
| Utility/status | `top.notifications`, `top.messages`, `top.settings`, `top.online`, `top.latency`, `chat.connection.offline`, `.connecting`, `.online`, `.reconnecting`, `.error`, `.full`                                                         |
| Navigation     | `nav.missions`, `nav.friends`, `nav.shop`, `nav.map`                                                                                                                                                                              |
| HUD            | `hud.hint`, `hud.zoomIn`, `hud.zoomOut`, `hud.resetView`                                                                                                                                                                          |
| Chat           | `chat.title`, `chat.subtitle`, `chat.placeholder`, `chat.send`, `chat.you`, `chat.empty`, `chat.notice.local`, `chat.notice.full`, `chat.rateLimited`, `chat.sendFailed`, `chat.seed.basket`, `chat.seed.dale`, `chat.seed.house` |
| Dock           | `dock.home.title`, `dock.home.meta`, `dock.avatar.title`, `dock.avatar.meta`, `dock.map.title`, `dock.map.meta`, `dock.open`                                                                                                      |
| Generic panel  | `panel.close`, `panel.comingSoon`                                                                                                                                                                                                 |
| Missions       | every `missions.*` key                                                                                                                                                                                                            |
| Friends        | every `friends.*` key, `commons.online`, `commons.away`, `commons.you`, `commons.now`                                                                                                                                             |
| Shop           | every `shop.*` key                                                                                                                                                                                                                |
| Map            | every `map.*` key                                                                                                                                                                                                                 |
| Home           | every `home.*` key                                                                                                                                                                                                                |
| Avatar         | every `avatar.*` key plus `HAIR_STYLE_LABELS`                                                                                                                                                                                     |
| Settings       | every `settings.*` key                                                                                                                                                                                                            |
| Notifications  | every `notifications.*` key                                                                                                                                                                                                       |
| Toasts         | `toast.saved`, `toast.invite`                                                                                                                                                                                                     |

Do not add a parallel dictionary or hardcode a translated string.

#### Slice B responsive behaviour

- **1440×900:** top bar across the top with profile left, currencies centered, utilities right; vertical nav under the profile; chat lower-left above the dock; three-card dock across the bottom; zoom stack on the right above the dock; scene visible in the center.
- **1280px:** same hierarchy; every visible HUD character, including badges and meta lines, computes to at least 12px. No transform scaling may reduce text below 12px.
- **1024px:** reduce fixed widths, keep all labels; chat narrows; dock cards remain three across.
- **820px:** top bar compresses; nav becomes a horizontal row under the top bar; dock cards shrink; chat remains a compact strip; panels become bottom sheets.
- **600px and below:** profile shows avatar, name, level, and XP bar; currency labels hide but values remain with accessible labels; utility buttons become icon-only with accessible labels; nav is a four-button horizontal rail; dock hides meta lines; chat shows a compact two-line message area and composer; zoom controls remain 44px touch targets; `hud.hint` is hidden.
- No horizontal scrolling at 390×844. Use `min-width: 0`, flexible grids, and safe-area insets.
- Respect `env(safe-area-inset-*)`.
- Mobile touch movement is not required; the mobile check is visual and interactive for panels/chat/zoom only.

#### Slice B accessibility

- Native `<dialog>` with `showModal()`, `aria-labelledby`, `aria-describedby`, focus containment, Escape close, and focus return.
- Every icon-only control has an accessible name from an i18n key.
- Panel open state uses `aria-pressed` on nav/dock/utility toggles rather than only visual styling.
- Chat log uses `role="log"` and polite live updates; toast uses `role="status"` and polite live updates.
- Progress bars use `role="progressbar"` with min/max/now and the mission title as label.
- Online/away status is textual; color is supplementary.
- Swatches and tabs use `aria-pressed` and a visible focus ring.
- Focus-visible outline is at least 2px with strong contrast.
- Body and meta text contrast meets 4.5:1 on the dark glass backgrounds; large text meets 3:1.
- `prefers-reduced-motion` disables HUD keyframe/transition motion and disables backdrop blur on mobile.
- Decorative SVG is hidden from assistive technology; accessible labels live on buttons and text.
- Touch targets are at least 44×44 CSS pixels.

#### Slice B CSS requirements

`base.css` defines the reset, `100dvh` app root with `100vh` fallback, palette tokens, font stacks, `.app-root`, `.scene-layer`, `.scene-canvas`, `.hud-layer`, screen-reader utility, focus-visible, scrollbar, and reduced-motion rules.

Token values must follow the art direction:

`--sky #cfe6f3`, `--grass #8cb873`, `--pavement #d8c5aa`, `--cream #f1e2cc`, `--coral #d95f56`, `--gold #f0c75e`, `--water #66c4e6`, `--navy #20293c`, `--violet #9b7bd4`, `--sage #7a9e7e`.
Add a dark glass surface, a light 1px border, 18–24px radii, and restrained shadows. Use `'Fredoka Variable'` for display/names/buttons and `'Nunito Variable'` for body/labels, with system fallbacks.

`hud.css` styles the top bar, profile, currencies, nav, chat, dock, zoom, toast, and the R3F overlay classes:
`.avatar-tag`, `.avatar-tag.is-self`, `.avatar-tag__you`, `.avatar-bubble`, `.cafe-sign`, `.cafe-sign__cup`.
`panels.css` styles the dialog/backdrop, panel surface/header/content/footer, all panel-specific layouts, illustrations, and responsive bottom sheets.

Class contract with Slice A/scene: `.app-root`, `.scene-layer`, `.scene-canvas`, `.hud-layer`, `.avatar-tag`, `.avatar-tag__you`, `.avatar-bubble`, `.cafe-sign`, `.cafe-sign__cup`. Slice B may add any other `hud-*`, `panel-*`, `dock-*`, or `chat-*` classes it needs.

No external images, remote fonts, CSS resets from CDNs, or copied UI assets. Use CSS gradients and inline SVG only.

#### Slice B verification

- `npx pnpm --filter @the-simsis/web exec vitest run src/ui/data.test.ts`
- `npx pnpm --filter @the-simsis/web typecheck`
- `npx pnpm --filter @the-simsis/web build`
- Manual checks in section 12 at 1440×900, 1280px, and 390×844.

### 4.4 Slice C — Repository completion and Podman full-stack

#### Files

| Action   | File                                                                     |
| -------- | ------------------------------------------------------------------------ |
| Create   | `README.md`                                                              |
| Create   | `AGENTS.md`                                                              |
| Create   | `compose.yaml`                                                           |
| Create   | `Containerfile`                                                          |
| Create   | `supabase/Containerfile`                                                 |
| Create   | `.containerignore`                                                       |
| Create   | `.github/workflows/ci.yml`                                               |
| Create   | `scripts/container-smoke.mjs`                                            |
| Create   | `supabase/migrations/20261204000100_initial_profiles_and_characters.sql` |
| Create   | `supabase/local/00_auth_shim.sql`                                        |
| Create   | `supabase/local/apply.sh`                                                |
| Create   | `supabase/local/verify.sql`                                              |
| Create   | `supabase/local/README.md`                                               |
| Modify   | `.env.example`                                                           |
| Modify   | `eslint.config.mjs`                                                      |
| Modify   | `.prettierignore`                                                        |
| Modify   | `packages/game-config/src/world.test.ts`                                 |
| Modify   | `packages/validation/src/index.test.ts`                                  |
| Generate | `pnpm-lock.yaml` via the first successful install; retain it             |

Do not edit web UI, scene, store, net, app entry, or worker behavior in this slice. Do not create deployment workflows, secrets, paid-service configuration, or a production Auth implementation. The `supabase/local/**` shim is local-only and must never be copied into `supabase/migrations/`.

#### FR-C1 — Quality-tool ignores

`eslint.config.mjs` must ignore `.agents/**` (and any other non-application tool asset directory that would otherwise be linted). `.prettierignore` must ignore `.agents` and keep the existing `docs/reference` and architecture-handbook exclusions. The purpose is to keep third-party skill assets out of application lint/format while still formatting all project-owned files.

Do not ignore `apps`, `packages`, `docs/specs`, `README.md`, `AGENTS.md`, `.github`, `compose.yaml`, or `supabase`.

#### FR-C2 — Test corrections

- Fix the two import paths listed in section 2.
- Replace the invalid slide-test scenario with a point immediately adjacent to the café's east wall so the x move is blocked and the z slide is accepted.
- Add `apps/web/src/ui/data.test.ts` as specified in Slice B. Keep the web test script as `vitest run`.
- Do not delete shared-package tests or weaken assertions to make the gate pass.

#### FR-C3 — README

`README.md` must be English and include:

- project name, one-paragraph description, and prototype status;
- explicit limitation statement: guest multiplayer only, no authentication, no production security, no real economy, no deployment;
- approved stack and repository layout;
- prerequisites: Podman with a Compose provider for the full-stack path; Node 24+ and pnpm 12 (via `npx pnpm` or Corepack) only for the optional host path;
- host quick start: `npx pnpm install`, `npx pnpm dev`, ports `5173`, `8787`, `8788`;
- container quick start from a clean checkout with no host Node/pnpm/Postgres/Wrangler: `podman compose up --build -d`, wait for health, open `http://localhost:5173/`, verify API `http://localhost:8787/health`, game-server `http://localhost:8788/health`, room `ws://localhost:8788/rooms/plaza:001`, and local DB `postgresql://simsis:simsis_local_dev@localhost:5432/the_simsis`;
- container lifecycle: `podman compose ps`, `podman compose logs -f`, `podman compose down`, `podman compose down -v` (database reset), `podman compose --profile test run --rm check`, `podman compose --profile test run --rm smoke`;
- baked-source tradeoff: containers include the source, so host edits require `podman compose up --build -d`; no bind mounts and no host toolchain;
- quality commands and the single-test example, both on host and inside `check`;
- environment table matching `.env.example`, including browser-visible `VITE_*`, local-only `POSTGRES_*`, worker origin allowlists, and the server-only Supabase placeholder;
- multiplayer summary: Worker + Durable Object, `/rooms/:roomId`, guest anonymity, 10-player limit, 8 KiB message cap, 750ms chat cooldown, no position persistence;
- local database summary: pinned Postgres 17.6 container, production Supabase migration applied unmodified, local-only `auth` shim outside `supabase/migrations`, RLS verification, no production Auth;
- art/asset policy: procedural/original assets, reference only;
- zero-cost and deployment status: no deployment performed, local containers only, free tiers are quotas not guarantees, verify before any future deploy;
- troubleshooting: ports `5173`/`8787`/`8788`/`5432`, origin allowlist, room full, WebSocket offline behavior, lockfile, Node version, database volume reset, migration re-application;
- links to the handbook, art direction, task record, and this spec.

Do not include invented live URLs, badges that imply deployment, or claims of production readiness.

#### FR-C4 — AGENTS.md

`AGENTS.md` must be English and include:

- project purpose and non-negotiable constraints (stack, zero cost/no card, server authority, no secrets, no per-frame React world state, i18n, English artifacts);
- the four-role workflow and handoff sequence (Orchestrator → Specifier → Implementer → Reviewer), with links to `.opencode/agents/*.md`;
- commands: install, dev, format, lint, typecheck, test, build, single test, `podman compose up --build -d`, `podman compose ps`, `podman compose logs -f`, `podman compose --profile test run --rm check`, `podman compose --profile test run --rm smoke`, `podman compose down`, `podman compose down -v`;
- ports and environment boundaries: web `5173`, API `8787`, game-server `8788`, DB `5432`, browser `ws://localhost:8788`, local DB URL;
- module ownership map: `apps/web/src/game`, `apps/web/src/ui`, `apps/web/src/state`, `apps/web/src/net`, `apps/web/src/styles`, `apps/api`, `apps/game-server`, `packages/*`, `supabase` (production migrations vs `supabase/local` shim), `scripts`, `docs`;
- coding rules: strict TypeScript, shared types/validation, no browser imports in Workers, no new dependencies without approval, no unrelated refactors;
- performance, accessibility, and i18n rules;
- security and migration rules: production migration is Supabase-native; the local shim is outside `supabase/migrations` and never deployable; local DB credentials are local-only;
- container rules: pinned images, non-root app/migrate users, no secrets in layers, baked source, health checks, dependency ordering, no Docker Desktop or host toolchain;
- definition of done and evidence requirements (commands actually run, container cold-start evidence, screenshots/manual checks, known limitations);
- note that `.agents/skills/**` are tool assets, excluded from lint/format, and not application code;
- instruction not to edit `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/reference/**`, or deploy without approval.

#### FR-C5 — Podman full-stack Compose environment

`compose.yaml` must define a project named `the-simsis`, all services, health checks, dependency ordering, and local-only defaults. Every application and backend component is containerized: web, API, game-server, PostgreSQL, and the one-shot migration/bootstrap. It must be runnable with **Podman Compose** and a Compose provider; Docker Desktop is not a dependency. It must not require a paid registry or any host-installed Node, pnpm, PostgreSQL, or Wrangler.

Verified in the inspection environment: Podman `6.2.0` is installed and rootless, the `podman compose` provider is Docker Compose `v5.6.0`, and the registry manifests for `node:24.23.0-alpine` and `postgres:17.6-alpine` resolve. The full stack has **not** yet been built or run; AC-33 onward is the verification gate. Do not claim full-stack compatibility until those pass.

Services:

| Service       | Image/build                                                | Command                                     | Host port                               | Readiness                                                    | Dependencies                                                                                                            | Profile |
| ------------- | ---------------------------------------------------------- | ------------------------------------------- | --------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------- |
| `db`          | pinned `postgres:17.6-alpine`                              | default Postgres entrypoint                 | `127.0.0.1:${POSTGRES_PORT:-5432}:5432` | `pg_isready` for the configured user/database                | none                                                                                                                    | default |
| `migrate`     | build from `supabase/Containerfile` (pinned Postgres base) | `/bin/sh /app/local/apply.sh`               | none                                    | one-shot exits 0 after shim, migration, and RLS verification | `db` with `condition: service_healthy`                                                                                  | default |
| `web`         | app image from root `Containerfile`                        | `pnpm --filter @the-simsis/web dev`         | `127.0.0.1:5173:5173`                   | HTTP `GET /` via `wget`                                      | `migrate` with `condition: service_completed_successfully`                                                              | default |
| `api`         | app image                                                  | `pnpm --filter @the-simsis/api dev`         | `127.0.0.1:8787:8787`                   | HTTP `GET /health` via `wget`                                | `migrate` with `condition: service_completed_successfully`                                                              | default |
| `game-server` | app image                                                  | `pnpm --filter @the-simsis/game-server dev` | `127.0.0.1:8788:8788`                   | HTTP `GET /health` via `wget`                                | `migrate` with `condition: service_completed_successfully`                                                              | default |
| `check`       | app image                                                  | `pnpm check`                                | none                                    | process exit                                                 | none                                                                                                                    | `test`  |
| `smoke`       | app image                                                  | `node scripts/container-smoke.mjs`          | none                                    | process exit                                                 | `web`/`api`/`game-server` with `condition: service_healthy`; `migrate` with `condition: service_completed_successfully` | `test`  |

Contract:

- `web` environment: `VITE_GAME_SERVER_URL=ws://localhost:8788`, `VITE_MULTIPLAYER=on`.
- The API and game-server local origin allowlist is `http://localhost:5173,http://127.0.0.1:5173`, committed in each `wrangler.jsonc` `vars.ALLOWED_ORIGINS`. Compose may also pass the same non-secret value for documentation/parity, but the Wrangler config is the authoritative local value. The browser must use `http://localhost:5173` or `http://127.0.0.1:5173`, not `http://0.0.0.0:5173`.
- Database environment: `POSTGRES_USER` default `simsis`, `POSTGRES_PASSWORD` default `simsis_local_dev`, `POSTGRES_DB` default `the_simsis`, `POSTGRES_PORT` default `5432`. These are local-only development credentials, not production secrets; Compose supplies the defaults so a clean checkout needs no `.env`. `.env` may override them.
- The `db` service uses a named volume declared as `the-simsis-db-data`. `migrate` has no host bind mounts; its SQL and scripts are baked into its pinned local image.
- The `smoke` service is the container-network test: it fetches the web root, API health, and game-server health, then opens a Node 24 WebSocket to `ws://game-server:8788/rooms/plaza:001`, sends `join`, and requires `welcome`.
- Use `start_period` values long enough for Postgres, Vite, and Wrangler; use `restart: "no"` for `migrate`; do not mount the Docker/Podman socket; do not use `privileged`, host networking, or `deploy:` sections.
- Source is **baked into images**, not bind-mounted. This is deterministic and requires no host toolchain, but source edits require a rebuild: `podman compose up --build -d` (or `podman compose build` followed by `podman compose up -d`). Inside the image, Vite/Wrangler watch the baked files; host edits do not hot-reload. Do not add anonymous node_modules volumes.

Documented command set (exact URLs and lifecycle):

- Start cold, foreground: `podman compose up --build`
- Start cold, detached: `podman compose up --build -d`
- Inspect: `podman compose ps`, `podman compose logs -f web api game-server db migrate`
- Web: `http://localhost:5173/`
- API health: `http://localhost:8787/health`; API instances: `http://localhost:8787/api/instances`
- Game health: `http://localhost:8788/health`
- Room WebSocket: `ws://localhost:8788/rooms/plaza:001`
- Local DB from host: `postgresql://simsis:simsis_local_dev@localhost:5432/the_simsis`
- Local DB inside Compose: `postgresql://simsis:simsis_local_dev@db:5432/the_simsis`
- Re-run bootstrap/verify: `podman compose run --rm migrate`
- Container quality gate: `podman compose --profile test run --rm check`
- Container network smoke: `podman compose --profile test run --rm smoke`
- Stop: `podman compose down` (keeps the DB volume)
- Reset database/bootstrap: `podman compose down -v` then `podman compose up --build -d`
- Rebuild after source or SQL changes: `podman compose up --build -d`; use `podman compose build --no-cache` only when dependency layers require it.

First start requires network access to pull the pinned public base images and pnpm packages. No host Node, pnpm, Postgres, or Wrangler is required.

#### FR-C6 — Containerfile(s) and container ignore

There are two custom images, both pinned and local-only:

1. **Root `Containerfile`** for web/API/game-server/check/smoke:
   - base `node:24.23.0-alpine` (verified manifest);
   - non-interactive Corepack, pnpm `12.26.0`;
   - work from `/app`;
   - copy manifests, lockfile, workspace config, TypeScript/ESLint/Prettier/Turbo config, and workspace package manifests first;
   - run `pnpm install --frozen-lockfile`;
   - copy application source and `scripts/container-smoke.mjs`;
   - chown the workspace to the existing non-root `node` user and run as `node`;
   - expose `5173`, `8787`, `8788`;
   - default command `pnpm dev`, with Compose overriding per service;
   - contain no secrets, no `.env`, no `.dev.vars`, no host build output.
2. **`supabase/Containerfile`** for the one-shot local migration/bootstrap:
   - base `postgres:17.6-alpine` (verified manifest);
   - copy `supabase/local` to `/app/local` (shim, apply script, verification) and `supabase/migrations` to `/app/migrations`;
   - run as the existing non-root `postgres` user;
   - command `/bin/sh /app/local/apply.sh`;
   - contain no credentials; database credentials arrive at runtime from Compose.

The database service uses the pinned official Postgres image rather than a custom image. No image is pushed to a registry; Compose tags local images (for example `the-simsis-dev:local` and `the-simsis-migrate:local`).

`.containerignore` for the root app build must exclude at least `node_modules`, `**/node_modules`, `dist`, `**/dist`, `coverage`, `.turbo`, `.wrangler`, `.git`, `.github`, `.agents`, `.opencode`, `docs`, `supabase`, `.env`, `.env.*`, `.dev.vars*`, logs, and editor/OS files. Keep `package.json`, `pnpm-lock.yaml`, workspace manifests, `tsconfig.base.json`, `turbo.json`, `eslint.config.mjs`, Prettier config, source, and `scripts/` in the context. The `supabase/` build context is small and contains only the local bootstrap image inputs.

#### FR-C7 — CI workflow

`.github/workflows/ci.yml` must:

- trigger on `pull_request` and on `push` to `main`;
- use `permissions: contents: read` only;
- use a concurrency group with cancel-in-progress;
- check out the repository, install pnpm `12.26.0`, install Node 24 with pnpm cache, and run `pnpm install --frozen-lockfile`;
- run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`;
- include a separate container build job that builds the root app image and the `supabase/Containerfile` migration image after the quality job; this is validation only and must not push or deploy;
- contain no secrets, no write permissions, no deployment step, no paid runner, and no `pull_request_target`;
- fail the job on any command failure.

The full Compose stack and container smoke are required locally (AC-33 onward), not in CI, to avoid consuming unnecessary free minutes. CI still validates both Containerfiles. Because the working tree is not a Git repository, YAML execution is deferred to the first real push. The file must be syntactically valid and Prettier-clean.

#### FR-C8 — Initial Supabase migration and RLS

Create one ordered migration, `supabase/migrations/20261204000100_initial_profiles_and_characters.sql`, with two user-owned tables.

`public.profiles`:

| Column         | Type          | Constraint                                                  |
| -------------- | ------------- | ----------------------------------------------------------- |
| `id`           | `uuid`        | primary key, references `auth.users(id)` on delete cascade  |
| `display_name` | `text`        | not null, `display_name = btrim(display_name)`, length 2–20 |
| `locale`       | `text`        | not null, default `'es'`, check in (`'es'`, `'en'`)         |
| `created_at`   | `timestamptz` | not null, default `now()`                                   |
| `updated_at`   | `timestamptz` | not null, default `now()`                                   |

`public.characters`:

| Column       | Type          | Constraint                                                                                   |
| ------------ | ------------- | -------------------------------------------------------------------------------------------- |
| `user_id`    | `uuid`        | primary key, references `public.profiles(id)` on delete cascade                              |
| `appearance` | `jsonb`       | not null, default matching `DEFAULT_APPEARANCE`, check `jsonb_typeof(appearance) = 'object'` |
| `created_at` | `timestamptz` | not null, default `now()`                                                                    |
| `updated_at` | `timestamptz` | not null, default `now()`                                                                    |

Also:

- Create or replace a `public.set_updated_at()` trigger function with a fixed empty `search_path` and no dynamic SQL; attach it to both tables.
- Enable row level security on both tables.
- Revoke all privileges from `anon`.
- Grant only the needed select/insert/update/delete privileges to `authenticated`; never grant to `anon`.
- Policies, all `to authenticated`:
  - `profiles` select: `auth.uid() = id`;
  - `profiles` insert: `with check (auth.uid() = id)`;
  - `profiles` update: `using (auth.uid() = id)` and `with check (auth.uid() = id)`;
  - `characters` select/update/delete: `auth.uid() = user_id`;
  - `characters` insert: `with check (auth.uid() = user_id)`.
- Do not add a delete policy for `profiles`.
- Do not add `anon` policies or public read access.
- Do not create economy, inventory, items, houses, furniture, friendships, missions, or progress tables in this migration. They belong to their roadmap phases and require separately reviewed policies.
- Do not add a signup trigger. Phase 4 creates the profile idempotently from the authenticated flow.

**Production migration boundary.** This migration is written against Supabase's real `auth.users` table and `auth.uid()` function. It must never be edited to reference a fake application auth schema. Production stays Supabase-native and is not deployed by TASK-001.

**Local-only bootstrap shim (outside the migration set).** To execute the same production migration in the local pinned Postgres container, add a clearly marked local shim under `supabase/local/`, never under `supabase/migrations/`:

- `00_auth_shim.sql` creates a minimal local `auth` schema with `auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, created_at timestamptz)`, local `anon`/`authenticated`/`service_role` roles, and a local `auth.uid()` that reads `request.jwt.claim.sub` (the Supabase convention). It also creates a local-only `public.local_schema_migrations(version text primary key, applied_at timestamptz)` marker table.
- `apply.sh` waits for Postgres, applies the shim, then applies each `supabase/migrations/*.sql` in lexical order. Each migration and its marker insert run in one transaction; already-applied versions are skipped so repeated `up` is idempotent. It then runs `verify.sql` and exits non-zero on failure.
- `verify.sql` asserts that `profiles` and `characters` exist, both have RLS enabled, the expected policies exist, the updated-at triggers exist, and `auth.uid()` exists. It seeds no user data.
- `supabase/local/README.md` states loudly that the shim is local-only, is not Supabase Auth, must never be deployed, and must never be copied into `supabase/migrations/`.

The local shim is applied only to the local Postgres container. It does not create production Auth, does not issue JWTs, and does not make the production migration depend on a fake schema. `podman compose down -v` destroys the local volume and forces a clean re-bootstrap. If a migration file is edited after being applied, reset the volume rather than mutating the marker table.

#### FR-C9 — Environment and lockfile

`.env.example` must document only variable names and safe local placeholders:

- `VITE_GAME_SERVER_URL=ws://localhost:8788`
- `VITE_MULTIPLAYER=on`
- `ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173` with a comment that Wrangler local values live in each `wrangler.jsonc` and the browser must use one of these origins
- `POSTGRES_USER=simsis`
- `POSTGRES_PASSWORD=simsis_local_dev` with a comment that this is a local-only development credential and must never be reused
- `POSTGRES_DB=the_simsis`
- `POSTGRES_PORT=5432`
- `VITE_SUPABASE_URL=`
- `VITE_SUPABASE_PUBLISHABLE_KEY=`
- `SUPABASE_SERVICE_ROLE_KEY=` with a comment that it is server-side only and must never be prefixed with `VITE_`

Compose uses `${POSTGRES_USER:-simsis}`, `${POSTGRES_PASSWORD:-simsis_local_dev}`, `${POSTGRES_DB:-the_simsis}`, and `${POSTGRES_PORT:-5432}` so a clean checkout works without `.env`. No real values, JWTs, or production credentials. The browser may contain only the publishable/anon Supabase key; Supabase variables are placeholders for phase 4 and are not passed to the local containers. `pnpm-lock.yaml` must exist and be immutable in CI. If pnpm reports a manifest or lifecycle-script incompatibility, fix the manifest configuration without adding dependencies.

#### Slice C verification

Host-toolchain path (optional developer convenience):

- `npx pnpm install`, then `npx pnpm install --frozen-lockfile`
- `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`, `npx pnpm test`, `npx pnpm build`

Podman-only full-stack path (canonical from a clean checkout):

- `podman compose config -q`
- `podman compose up --build -d`
- `podman compose ps`; wait for `db` healthy, `migrate` exited 0, and `web`/`api`/`game-server` healthy
- `curl -fsS http://localhost:8787/health`
- `curl -fsS http://localhost:8788/health`
- `curl -fsS http://localhost:5173/ | grep -q 'id="root"'`
- `podman compose logs migrate`; confirm shim, migration, and RLS verification
- `podman compose exec db psql -U simsis -d the_simsis -c '\dt public.*'`
- `podman compose --profile test run --rm check`
- `podman compose --profile test run --rm smoke`
- `podman compose down`
- `podman compose down -v`; then repeat the cold start to prove clean re-bootstrap

Run the migration/RLS, container-stack, and CI static checks in section 12.

### 4.5 Required corrections vs optional improvements

Required: all items in sections 4.2–4.4, section 2 defects, and all acceptance criteria in section 11.

Optional and not acceptance-blocking:

- emoji picker in chat;
- touch joystick or click-to-move;
- camera rotation;
- real matchmaking integration in the web client;
- Playwright/visual regression tests;
- Supabase CLI/local Supabase Auth stack (the plain-Postgres local shim is the selected path);
- optional bind-mount hot-reload override (the required path intentionally bakes source);
- deployment workflows, Pages/R2 hosting, custom domains;
- chat moderation, persistence, or a profanity filter;
- real economy, item prices, purchases, missions, friends, homes, or furniture;
- performance profiling beyond the checks in section 12.

## 5. Non-functional requirements

- **Performance:** maintain a readable 60fps target at 1440×900 on a mid-range integrated GPU. Cap DPR at 1.75, keep the existing 2048 shadow map, avoid post-processing, and do not add per-frame React updates. HUD updates only for UI events, room roster changes, and the throttled local-position sample (about 7Hz, only consumed by the map).
- **Bundle and asset weight:** no new dependencies; fonts are bundled from `@fontsource-variable`; HUD art is inline SVG/CSS; 3D is procedural. No model/texture download over WebSocket.
- **Input frequency:** client movement snapshots remain at the existing 100ms cadence (10Hz), ping every 5s, and chat only on submit. The server keeps its 8KiB message cap, 750ms chat cooldown, and movement clamp.
- **Accessibility:** target WCAG 2.2 AA for the HUD. Native modal semantics, keyboard operation, visible focus, 44px targets, text contrast, live regions, no color-only meaning, and reduced-motion support.
- **Internationalization:** Spanish is the default; English is complete; locale and appearance persist across reload through the existing store; `document.lang` and title follow the locale. No hardcoded game prose.
- **Responsive:** 1440×900, 1280px, 1024px, 820px, 600px, and 390×844 must remain usable. No horizontal scroll. No HUD text below 12px at 1280px.
- **Compatibility:** current Chrome, Edge, Firefox, and Safari with WebGL2. Do not target legacy browsers.
- **Code quality:** strict TypeScript, existing ESLint/Prettier rules, no `any` unless unavoidable and justified, no unused code, no new lint disables except the existing connection-effect comment if still needed.
- **Documentation:** README, AGENTS, task/spec links, environment variables, ports, limitations, container lifecycle, and verification commands are accurate in English.
- **Full-stack container parity:** a clean checkout runs the complete bundle with Podman plus a Compose provider only. No Docker Desktop or host Node/pnpm/PostgreSQL/Wrangler is required. Pinned images, non-root app/migrate users, health checks, dependency ordering, a one-shot migration/bootstrap, and a named DB volume are required.
- **Deterministic startup/teardown:** `db` must be healthy before `migrate`; `migrate` must exit 0 before web/API/game-server start; health checks must be meaningful; `podman compose down` must stop cleanly; `podman compose down -v` must reset the database and force a clean re-bootstrap.
- **Database boundary:** the production migration remains Supabase-native; the local plain-Postgres shim lives under `supabase/local/` and is never part of `supabase/migrations/`. The shim must not create production Auth or be deployed.
- **Security:** no secrets in the client or repository; server authority preserved; RLS on both user-owned tables; local DB credentials are local-only and never reused; guest mode clearly labeled; no production-security claims.
- **Zero cost:** no paid service, paid dependency, paid runner, card-required trial, or deployment. Public pinned base images and local Podman builds only. Free-tier quotas are treated as limits, not guarantees.

## 6. Out of scope

- Supabase Auth UI, email confirmation, login, password recovery, sessions, and authenticated worker requests.
- Production authentication or authorization on the WebSocket; guest mode remains anonymous.
- Economy mutation, purchases, inventory, currency balances in the database, transaction ledgers, mission claims/rewards, or real progression.
- Homes, furniture placement, home visits, instance travel, and matchmaking capacity checks.
- Production deployment to Cloudflare Pages/Workers, Supabase production project creation, custom domains, DNS, R2, or CDNs.
- Load testing, capacity guarantees, MCP integrations, deployment pipelines, secret rotation, monitoring, and alerting.
- Authored GLB characters/environments, audio, animation pipelines, and licensed third-party assets.
- Touch movement, click-to-move, camera rotation, mobile-native wrappers, and gamepad support.
- Chat persistence, moderation, reporting, profanity filtering, private messages, and message history.
- Playwright/visual-regression tooling, jsdom/Testing Library, and end-to-end browser automation outside the container smoke script.
- Supabase CLI/local Supabase Auth stack; production Auth; production database hosting or migrations. The selected local path is plain Postgres plus the local-only bootstrap shim.
- Docker Desktop, host-installed Node/pnpm/PostgreSQL/Wrangler as required dependencies, or a paid container registry.
- Rewriting `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, the reference image, or the task record's product scope.

## 7. Affected modules and files

### New files

`apps/web/src/App.tsx`, `apps/web/src/game/GameCanvas.tsx`, `apps/web/src/game/scene/PlazaScene.tsx`, all Slice B files under `apps/web/src/ui/**`, `apps/web/src/styles/base.css`, `apps/web/src/styles/hud.css`, `apps/web/src/styles/panels.css`, `README.md`, `AGENTS.md`, `compose.yaml`, `Containerfile`, `supabase/Containerfile`, `.containerignore`, `.github/workflows/ci.yml`, `scripts/container-smoke.mjs`, `supabase/migrations/20261204000100_initial_profiles_and_characters.sql`, `supabase/local/00_auth_shim.sql`, `supabase/local/apply.sh`, `supabase/local/verify.sql`, `supabase/local/README.md`.

### Modified files

`apps/web/src/game/systems/useKeyboard.ts`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/net/roomClient.ts`, `.env.example`, `eslint.config.mjs`, `.prettierignore`, `packages/game-config/src/world.test.ts`, `packages/validation/src/index.test.ts`.

### Generated files

`pnpm-lock.yaml`, `apps/web/dist/**`, `apps/*/dist/**` (build outputs, ignored).

### Explicitly untouched

`apps/web/src/main.tsx` (its three CSS imports and App import are already correct), `apps/web/src/state/useGameStore.ts`, `apps/web/src/state/useRoomStore.ts`, `apps/web/src/net/runtime.ts`, `apps/web/src/net/useRoomConnection.ts`, `apps/web/src/game/systems/CameraRig.tsx`, `apps/web/src/game/systems/localPlayer.ts`, `apps/web/src/game/textures.ts`, all scene files other than `Characters.tsx`, `apps/api/src/index.ts`, `apps/game-server/src/**`, `packages/game-config/src/i18n.ts`, `packages/game-config/src/palette.ts`, `packages/game-config/src/world.ts`, `packages/game-config/src/gameplay.ts`, `packages/game-types/src/index.ts`, `packages/validation/src/index.ts`, `packages/validation/src/index.test.ts` except the import path, `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/reference/**`, `docs/tasks/TASK-001.md`, `.opencode/agents/**`, `.agents/skills/**`.

## 8. Data and API contracts

### 8.1 Game store

The existing `GameState` contract is preserved:

| Field              | Type               | Notes                        |
| ------------------ | ------------------ | ---------------------------- |
| `panel`            | `PanelId \| null`  | exactly one panel open       |
| `chatOpen`         | `boolean`          | default `true`               |
| `locale`           | `Locale`           | `es` default, `en` supported |
| `playerName`       | `string`           | max 20 characters            |
| `appearance`       | `AvatarAppearance` | palette indexes              |
| `chatMessages`     | `ChatEntry[]`      | capped at 80                 |
| `toast`            | `string \| null`   | transient                    |
| `zoomMultiplier`   | `number`           | clamped by `CAMERA_LIMITS`   |
| `cameraResetToken` | `number`           | increments on reset          |
| `localPosition`    | `LocalPosition`    | throttled minimap sample     |

Actions remain `openPanel`, `closePanel`, `toggleChat`, `setLocale`, `setPlayerName`, `updateAppearance`, `resetAppearance`, `appendChat`, `appendSystemChat`, `showToast`, `dismissToast`, `setZoomMultiplier`, `nudgeZoom`, `resetCamera`, `setLocalPosition`.

No new fields. HUD-local state (draft avatar, active shop tab, active home room, invited friend IDs) stays inside the panel component and resets on close.

### 8.2 UI component contracts

```ts
export function Hud(): React.ReactNode;
export function TopBar(): React.ReactNode;
export function PanelHost(): React.ReactNode;
export function AvatarPortrait(props: {
  appearance: AvatarAppearance;
  className?: string;
}): React.ReactNode;
export function AvatarStage(props: { appearance: AvatarAppearance }): React.ReactNode;
export function NeighborhoodMap(props: {
  position: LocalPosition;
  current: 'plaza';
}): React.ReactNode;
```

`PanelShell` is defined in FR-B7. `HomeIllustration` accepts `{ room: 'living' | 'kitchen' | 'bedroom' }`. `ProgressBar` accepts `{ value: number; max: number; label: string }`. `IconButton` accepts `{ label: string; children: React.ReactNode; pressed?: boolean; onClick: () => void; className?: string }`.

### 8.3 Room protocol

No changes to `packages/game-types` or `packages/validation`.

Client messages: `join`, `move`, `profile`, `chat`, `ping`.
Server messages: `welcome`, `player-joined`, `player-left`, `player-moved`, `player-profile`, `chat`, `pong`, `error`.

Existing rules remain:

- `PROTOCOL_VERSION = 1`;
- 10 players maximum;
- names 2–20 characters with the shared regex;
- appearance indexes validated by `avatarAppearanceSchema`;
- chat 1–200 characters, 750ms cooldown;
- movement step clamped from the last accepted time; positions pass through `moveWithCollision`;
- 8KiB maximum client message;
- ping every 5s; no continuous server simulation loop;
- no positions persisted.

Close codes `4001` (protocol mismatch) and `4004` (room full) keep their client meaning. The client maps `room-full` to `chat.connection.full` and `chat.notice.full`.

### 8.4 HTTP API

No changes to `apps/api`:

- `GET /health` → `{ ok: true, service: 'the-simsis-api', version: '0.1.0' }`.
- `GET /api/instances` → two prototype plaza instances with `maxPlayers: 10` and `websocketPath: '/rooms/:id'`.
- `GET /api/matchmaking/plaza` → random prototype room and `websocketPath`.
- CORS allows only configured origins; default local origins are `http://localhost:5173` and `http://127.0.0.1:5173`.
- Non-GET methods return 405; unknown paths return 404 JSON.

The HUD does not call the API.

### 8.5 Supabase schema and local database bootstrap

The production schema is defined in FR-C8. Both tables are user-owned, RLS-enabled, and deny `anon`. `profiles.id` is the Supabase auth user UUID; `characters.user_id` is one-to-one with `profiles.id`. Appearance is JSONB matching `AvatarAppearance`; the server-side Zod schema remains the validation authority for indexes.

Local execution contract:

- `db` is a pinned plain PostgreSQL `17.6` container, not a Supabase stack and not production Auth.
- `migrate` is a one-shot container built from `supabase/Containerfile`. It waits for `db`, applies `supabase/local/00_auth_shim.sql`, then applies missing `supabase/migrations/*.sql` in lexical order, records versions in `public.local_schema_migrations`, runs `supabase/local/verify.sql`, and exits 0.
- The shim provides only the local prerequisites the production migration expects: schema `auth`, a minimal `auth.users` table, roles `anon`/`authenticated`/`service_role`, and `auth.uid()` reading `request.jwt.claim.sub`. It is not an Auth service, does not issue tokens, and is outside `supabase/migrations/`.
- The local shim is idempotent. Re-running `migrate` skips already-applied migration versions. `podman compose down -v` removes the DB volume and forces a clean shim + migration + verification cycle.
- `verify.sql` must fail the container if `profiles`/`characters` are missing, RLS is not enabled, expected policies are missing, updated-at triggers are missing, or `auth.uid()` is missing.
- The production migration must remain valid for Supabase and must never reference the local shim.

### 8.6 Environment variables

| Variable                        | Consumer                                                           | Exposure                                                              |
| ------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `VITE_GAME_SERVER_URL`          | web container                                                      | browser-visible; `ws://localhost:8788`                                |
| `VITE_MULTIPLAYER`              | web container                                                      | browser-visible; `on`                                                 |
| `ALLOWED_ORIGINS`               | API and game-server `wrangler.jsonc`; documented in `.env.example` | not a secret, not authentication                                      |
| `POSTGRES_USER`                 | db/migrate containers                                              | local-only development credential identity                            |
| `POSTGRES_PASSWORD`             | db/migrate containers                                              | local-only development credential; never reuse                        |
| `POSTGRES_DB`                   | db/migrate containers                                              | local-only database name                                              |
| `POSTGRES_PORT`                 | Compose host port mapping                                          | local-only; default `5432`                                            |
| `VITE_SUPABASE_URL`             | future web                                                         | browser-visible; placeholder in TASK-001                              |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | future web                                                         | browser-visible publishable/anon key only; placeholder                |
| `SUPABASE_SERVICE_ROLE_KEY`     | future server only                                                 | never client-visible, never committed, not passed to local containers |

Compose supplies defaults for all `POSTGRES_*` values, so a clean checkout needs no `.env`. `.env` may override local values. The browser receives only `VITE_*`; database credentials and the service-role placeholder never reach the web container.

### 8.7 Container and local network contract

- Services and ports: `web` `127.0.0.1:5173:5173`, `api` `127.0.0.1:8787:8787`, `game-server` `127.0.0.1:8788:8788`, `db` `127.0.0.1:${POSTGRES_PORT:-5432}:5432`.
- Exact host URLs: web `http://localhost:5173/`, API `http://localhost:8787/health`, game-server `http://localhost:8788/health`, room `ws://localhost:8788/rooms/plaza:001`, DB `postgresql://simsis:simsis_local_dev@localhost:5432/the_simsis`.
- Exact Compose-internal URLs: API `http://api:8787/health`, game-server `http://game-server:8788/health`, room `ws://game-server:8788/rooms/plaza:001`, DB `postgresql://simsis:simsis_local_dev@db:5432/the_simsis`.
- Browser origin must be `http://localhost:5173` or `http://127.0.0.1:5173`; both are in the API/game-server allowlist.
- Health and ordering: `db` uses `pg_isready`; `migrate` depends on `db` healthy and must exit 0; `web`, `api`, and `game-server` depend on `migrate` completed successfully; `smoke` depends on all three HTTP services healthy. `check` has no service dependency.
- One-shot migration: `migrate` is `restart: "no"`; its local Postgres image is built from `supabase/Containerfile` with no credentials baked in.
- Source is baked into images. Rebuild with `podman compose up --build -d`; no bind mounts, no host toolchain, no Docker Desktop.
- `podman compose down` stops and removes containers/network but keeps the named DB volume; `podman compose down -v` also removes the volume and forces re-bootstrap.
- The `smoke` service runs inside the app image on the Compose network and verifies web/API/game health plus a WebSocket `join`/`welcome` against `ws://game-server:8788/rooms/plaza:001`.

### 8.8 CSS and HTML contract

Slice A/scene consume: `.app-root`, `.scene-layer`, `.scene-canvas`, `.hud-layer`, `.avatar-tag`, `.avatar-tag__you`, `.avatar-bubble`, `.cafe-sign`, `.cafe-sign__cup`.

Slice B owns the token names, HUD layout classes, and panel classes. The HUD layer is above R3F `Html`; the native dialog is above everything.

## 9. Security considerations

- **Guest mode is not production security.** Anonymous UUIDs, an origin allowlist, and a room capacity check do not authenticate users. The UI and README must state that this is a development/guest prototype. Do not advertise protected accounts, ownership, or safe public play.
- **Server authority.** The Durable Object validates every client message with Zod, requires `join` before other messages, validates protocol version, caps room membership, clamps movement steps, runs shared collision rules, normalizes rotation, rate-limits chat, and caps wire messages. The client must not be treated as authoritative for position, room admission, rewards, currency, inventory, or ownership.
- **Client validation is defense in depth.** `parseServerMessage` protects the browser from malformed server output, but it does not replace server checks.
- **Origin allowlisting is not authentication.** Non-browser clients can omit or spoof `Origin`. Keep the allowlist for browser hygiene; do not claim it is an access-control boundary.
- **Chat.** Text is limited to 200 characters, validated on the server, rate-limited, and rendered as React text. Do not use `dangerouslySetInnerHTML`, auto-link, or render HTML. Do not persist chat in TASK-001.
- **HUD prototype actions.** Mission claim, shop purchase, friend invite, home edit, and map travel are disabled or local-only. They must not call APIs, mutate economy state, or imply server-backed rewards. The UI must label unavailable features with `panel.comingSoon`/`shop.soon`/`home.soon`/`map.soon`.
- **Secrets.** The browser may contain only `VITE_*` values. `SUPABASE_SERVICE_ROLE_KEY` must never be prefixed with `VITE_`, imported by web code, logged, committed, or copied into an image. `.env`, `.dev.vars`, and real values stay ignored. The `POSTGRES_PASSWORD` default is a local-only development credential and must never be reused for any hosted database.
- **Local auth shim boundary.** `supabase/local/**` is local-only. It is not Supabase Auth, does not issue JWTs, must never be deployed, and must never be copied into `supabase/migrations/`. The production migration remains Supabase-native and must not be rewritten around the shim.
- **Database exposure.** The DB host port binds to `127.0.0.1` only. Local credentials are supplied at container runtime, not baked into the app or migration image. The local DB volume is development data only.
- **RLS.** Both user-owned tables enable RLS, revoke `anon`, grant only `authenticated`, derive ownership from `auth.uid()`, and deny cross-user reads/writes by default. Service-role access bypasses RLS and must remain server-side. No public read policies.
- **Input and output.** All untrusted WebSocket input is size-capped and schema-validated. The server sends only validated message shapes. No assets flow through WebSockets. No full auth payloads, tokens, or passwords exist in this task.
- **CI.** Workflow permissions are read-only, there are no secrets, no deployment, no `pull_request_target`, and untrusted fork code cannot receive privileged tokens.
- **Container.** The app and migration images run as non-root users (`node` and `postgres`). No Docker/Podman socket is mounted, no container is privileged, no host networking is used, and no paid registry is used. `.containerignore` excludes env files and tool assets. Images contain no secrets and no production credentials.
- **Compose.** Local ports are bound to `127.0.0.1`; only the browser origin allowlist is exposed to the game server. `migrate` is a one-shot service; `db` is the only long-running stateful service and uses a named volume.
- **Dependency surface.** No new dependencies. Do not add CDN scripts, remote fonts, analytics, or third-party trackers.

## 10. Free-tier and deployment impact

| Area                        | TASK-001 use                                                         | Free-tier impact                                                | Guardrail                                                                 |
| --------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Cloudflare Workers          | Local `wrangler dev` in containers for API and game-server           | None until deploy                                               | No deploy; verify request/CPU quotas before future deploy                 |
| Durable Objects             | Local `PlazaRoom`, WebSocket hibernation, event-driven handlers      | None until deploy; DO storage/CPU/connection limits apply later | No continuous loop, compact messages, 10 players, no position persistence |
| Supabase                    | One production migration applied only to a local plain-Postgres shim | No Supabase project, no hosted database, no cost                | No service key in client, RLS on both tables, no production project       |
| Local PostgreSQL            | Pinned `postgres:17.6-alpine` container and named volume             | Local CPU/RAM/disk only                                         | Local-only credentials, no host Postgres, `down -v` resets                |
| GitHub Actions              | PR/push quality checks and both container builds                     | Uses free minutes; private-repo allowances vary                 | No paid runners, no deployment, read-only token, no full-stack CI run     |
| Podman / container registry | Local app and migration images built from public pinned bases        | Local only                                                      | No paid registry, no secrets in images, no Docker Desktop                 |
| Static assets               | Fonts from npm, inline SVG, procedural 3D                            | Bundled into the web build                                      | No R2/CDN/paid asset host                                                 |

Deployment is explicitly out of scope. No production URLs, provider account IDs, or capacity promises are part of this task. Free-tier limits are quotas, not guarantees; re-verify Cloudflare, Supabase, Brevo, and GitHub terms before any future deployment.

## 11. Acceptance criteria (testable)

AC-01–AC-08 express the quality/development/room-smoke gates with a host toolchain. AC-37 is the container-only equivalent of the five quality commands, and AC-34 is the container-network room smoke. A clean checkout that has only Podman and a Compose provider is accepted through AC-26–AC-38 without running AC-01–AC-08; when both toolchains are present, both paths must agree.

- [ ] **AC-01 — Reproducible install.** From the completed tree, `npx pnpm install` succeeds, creates/preserves `pnpm-lock.yaml`, and a following `npx pnpm install --frozen-lockfile` succeeds.
- [ ] **AC-02 — Format gate.** `npx pnpm format:check` exits 0, including after `.agents` is excluded from Prettier traversal.
- [ ] **AC-03 — Lint gate.** `npx pnpm lint` exits 0; third-party skill assets under `.agents` are not linted.
- [ ] **AC-04 — Type gate.** `npx pnpm typecheck` exits 0 for web, API, game-server, and all packages.
- [ ] **AC-05 — Test gate.** `npx pnpm test` exits 0; the corrected world/validation tests and the new web data test execute; no package uses `--passWithNoTests` to hide missing tests.
- [ ] **AC-06 — Build gate.** `npx pnpm build` exits 0; Vite produces `apps/web/dist`, and both Workers complete `wrangler deploy --dry-run` builds without credentials.
- [ ] **AC-07 — Dev stack smoke.** `npx pnpm dev` starts web on 5173, API on 8787, and game-server on 8788; the web root serves the app, `GET /health` on both Workers returns `ok: true`, and no startup error is logged.
- [ ] **AC-08 — Room join path.** A Node 24 WebSocket client connects to `ws://localhost:8788/rooms/plaza:001`, sends a valid `join`, and receives `welcome` with a non-empty `selfId`, `roomId: 'plaza:001'`, and a valid player. Malformed JSON returns `error` with code `invalid-json`; a chat before join returns `join-required`.
- [ ] **AC-09 — Scene assembly.** `App` renders one full-viewport orthographic canvas with all listed scene components, the isometric plaza is visible, NPCs/local avatar render, and the browser console has no uncaught runtime error.
- [ ] **AC-10 — Top bar.** The top bar shows the avatar portrait, player name, level, XP bar/value, coins, gems, notifications, messages, settings, and connection status; coin/gem values use locale-aware grouping and all labels come from i18n keys.
- [ ] **AC-11 — Navigation and dock.** The four nav entries and three dock cards open the correct panel; active nav/dock controls expose `aria-pressed`; the map opens from both entry points.
- [ ] **AC-12 — Panel lifecycle.** All eight panels open as native modal dialogs with title/subtitle, close by button, backdrop, and Escape, restore focus to the trigger, and allow only one panel at a time. Movement keys do not move the avatar while a panel is open.
- [ ] **AC-13 — Missions and friends are UI-only.** Mission progress/ rewards render, every claim control is disabled with a localized coming-soon indication, the friends list renders connected and demo neighbors, and an invite only changes local state plus a localized toast. No HTTP/WebSocket message is sent by either panel.
- [ ] **AC-14 — Shop, home, and map are read-only.** Shop tabs/filter items and show `shop.soon`; home shows three room illustrations/tabs and a disabled edit action; map shows plaza as current, a player dot derived from `localPosition`, and disabled travel for café/park/home. No economy, furniture, ownership, or instance state is mutated.
- [ ] **AC-15 — Avatar draft/save.** Changing name or appearance updates the panel preview only; closing without saving leaves the saved avatar unchanged; saving with a 2–20 character name updates the 3D avatar and dock portrait, shows `avatar.saved`, and survives reload. Reset returns the draft to the default.
- [ ] **AC-16 — Locale.** The default locale is Spanish; switching to English updates every HUD panel, chat, toast, document language, and document title; the choice survives reload; all `locale`-sensitive numbers and strings follow the selected locale.
- [ ] **AC-17 — Local/demo chat.** While the room is offline, connecting, or reconnecting, the chat shows the localized demo transcript (or empty state), shows `chat.notice.local`, sends locally with an immediate self entry, enforces 200 characters, and never crashes or reconnects rapidly when the game server is absent.
- [ ] **AC-18 — Online chat and presence.** With two tabs, both receive each other in the roster, movement is visible in the other tab, chat is delivered once to sender and peers, join/leave notices appear, and a second chat inside 750ms produces the localized rate-limit toast.
- [ ] **AC-19 — Performance guardrails.** No `useFrame` callback writes React state except the existing throttled `setLocalPosition` at roughly 7Hz; moving for 5 seconds does not produce per-frame render storms in the top bar, chat, or dock; DPR is capped at 1.75; no new write occurs for every frame.
- [ ] **AC-20 — Desktop visual check.** At 1440×900 the scene, profile/XP, currencies, utility icons, nav, chat, three-card dock, zoom, and hint match the approved hierarchy, do not overlap, and a panel leaves the living scene visible around the translucent sheet.
- [ ] **AC-21 — Responsive and text size.** At 1280px no visible HUD character computes below 12px. At 390×844 there is no horizontal overflow, the nav/dock/chat remain usable, panels fit as bottom sheets, and touch targets are at least 44px.
- [ ] **AC-22 — Accessibility.** Keyboard-only use reaches every control; dialogs contain focus and restore it; icon-only controls have accessible names; chat/toast/progress expose live/progress semantics; status is textual; focus indicators and contrast are visible; reduced-motion disables HUD animation.
- [ ] **AC-23 — i18n purity.** No new user-facing prose is hardcoded in JSX/TSX; the NPC bubble no longer hardcodes Spanish; all new copy resolves through `MessageKey`; English remains complete; proper nouns, emoji, numeric values, locale codes, and café signage are the only exceptions.
- [ ] **AC-24 — Secret hygiene.** `SUPABASE_SERVICE_ROLE_KEY` and `service_role` are absent from `apps/web`, the production bundle, and client logs; no real JWT/secret appears in the tree; only the publishable Supabase key is documented for the browser; `.env`/`.dev.vars` remain ignored.
- [ ] **AC-25 — Documentation.** `README.md` and `AGENTS.md` exist in English, contain the required commands, ports, roles, boundaries, guest-mode limitation, zero-cost status, and no production/deployment claim. Their commands match the implementation.
- [ ] **AC-26 — Podman Compose definition.** `podman compose config -q` succeeds without Docker Desktop. Services are `db`, one-shot `migrate`, `web`, `api`, `game-server`, plus `check` and `smoke` under the `test` profile. Ports bind to `127.0.0.1`; `db` has `pg_isready`; `migrate` depends on `db` with `condition: service_healthy`; web/API/game-server depend on `migrate` with `condition: service_completed_successfully`; web/API/game-server have HTTP health checks; `db` has a named volume; no secrets, deploy sections, host networking, privileged containers, or Docker socket mounts exist.
- [ ] **AC-27 — Container images.** The root app image and `supabase/Containerfile` migration image build from pinned bases (`node:24.23.0-alpine`, `postgres:17.6-alpine`); app runs as `node`, migrate as `postgres`, DB as the official Postgres user; no `.env`/`.dev.vars`/production credentials are baked in; `.containerignore` excludes secrets, tool assets, `supabase`, and build output; no paid registry is used.
- [ ] **AC-28 — CI definition.** `.github/workflows/ci.yml` triggers PRs and pushes to `main`, uses read-only permissions, installs with a frozen lockfile, runs format/lint/typecheck/test/build, builds both Containerfiles without deploying, and contains no secrets, write permissions, deployment, or `pull_request_target`.
- [ ] **AC-29 — Migration and RLS.** The production migration creates `profiles` and `characters`, enables RLS on both, revokes `anon`, defines only `authenticated` own-row policies (select/insert/update for profiles; select/insert/update/delete for characters), includes the locale/name checks and the JSONB appearance default/object check, and attaches updated-at triggers. No economy/home/friend tables or public policies exist. The migration remains Supabase-native and is not rewritten around the local shim.
- [ ] **AC-30 — Environment reconciliation.** `.env.example` lists `VITE_GAME_SERVER_URL`, `VITE_MULTIPLAYER`, `ALLOWED_ORIGINS`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, and the Supabase placeholders with safe local-only values; `SUPABASE_SERVICE_ROLE_KEY` is commented server-only; worker origins match `wrangler.jsonc`; Compose supplies DB defaults so a clean checkout needs no `.env`; no real secret is present.
- [ ] **AC-31 — Server-authoritative movement.** With two clients in a room, one sends an out-of-bounds move; the observing client receives a position clamped inside `WORLD_BOUNDS` and outside colliders/fountain, not the raw client value. Separately, the server rejects unjoined, non-JSON, oversized, or schema-invalid messages with errors rather than crashing.
- [ ] **AC-32 — Graceful degradation.** With the game server stopped, the web app still loads in local/demo mode (offline/connecting/reconnecting), shows the localized connection state, allows local avatar movement, zoom, panels, and local chat without uncaught errors; when the server returns, the client reconnects and restores the roster/chat path.
- [ ] **AC-33 — Cold Podman-only start.** From a clean checkout on a machine with Podman plus a Compose provider and no host Node, pnpm, PostgreSQL, or Wrangler, `podman compose up --build -d` builds all images and starts `db` → `migrate` → `web`/`api`/`game-server`; `podman compose ps` shows `db` and the three apps healthy and `migrate` exited 0. The web root, API `/health`, and game-server `/health` all respond successfully.
- [ ] **AC-34 — Container network smoke.** `podman compose --profile test run --rm smoke` passes inside the Compose network: it fetches `http://web:5173/`, `http://api:8787/health`, and `http://game-server:8788/health`, then connects to `ws://game-server:8788/rooms/plaza:001`, sends `join`, and receives `welcome`. A browser at `http://localhost:5173` can also complete the same room join through `ws://localhost:8788` with the allowed origin.
- [ ] **AC-35 — Database bootstrap and RLS.** The `migrate` service applies `supabase/local/00_auth_shim.sql` and the unmodified `supabase/migrations/20261204000100_initial_profiles_and_characters.sql`, records the version in `public.local_schema_migrations`, runs `verify.sql`, and exits 0. `profiles` and `characters` exist with RLS enabled and the expected policies/triggers; a second `podman compose up` skips the applied migration; `podman compose down -v` followed by a cold start re-applies it cleanly. The shim stays outside `supabase/migrations/` and is clearly local-only.
- [ ] **AC-36 — Deterministic teardown.** `podman compose down` stops and removes all containers/network while preserving the named DB volume; `podman compose down -v` removes the volume; both commands exit 0 and leave no orphaned project containers. Logs remain inspectable with `podman compose logs` before teardown.
- [ ] **AC-37 — Containerized quality gates.** `podman compose --profile test run --rm check` runs `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` entirely inside the app image and exits 0, with no host Node or pnpm.
- [ ] **AC-38 — Baked-source rebuild.** The containers bake source rather than bind-mount it. A visible source change made on the host is not present until `podman compose up --build -d` (or `podman compose build` + `up -d`); after the rebuild it is present, with no host toolchain and no anonymous node_modules volumes.

## 12. Test scenarios

1. **Install and quality gate.** In a clean shell, run `npx pnpm install`, then `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`, `npx pnpm test`, and `npx pnpm build`. Expected: every command exits 0; the lockfile is present; the test output lists the world, validation, and web data tests.
2. **Dev stack.** Run `npx pnpm dev` in one terminal. Expected: Vite on 5173, API on 8787, game-server on 8788. Run `curl -fsS http://localhost:8787/health`, `curl -fsS http://localhost:8788/health`, and `curl -fsS http://localhost:5173/ | grep -q 'id="root"'`. Expected: `ok: true` from both Workers and the app HTML from Vite.
3. **API surface.** Request `/api/instances` and `/api/matchmaking/plaza`; expect two plaza instances and a room path. Send an `Origin: http://localhost:5173` request and expect `access-control-allow-origin`; send a disallowed origin and expect no allow header. Request `/rooms/not-a-room` and a non-upgrade room request on 8788; expect 404 and 426 respectively.
4. **Room protocol.** Use a Node 24 WebSocket client: connect to `ws://localhost:8788/rooms/plaza:001`; send `{ type: 'join', protocolVersion: 1, name: 'SmokeTest', appearance: <valid> }`; expect `welcome`. Send malformed JSON; expect `error invalid-json`. Open a second client, move the first near the world edge with an oversized position; expect the second client to receive a clamped `player-moved`. Send two chats inside 750ms; expect a rate-limited error. Close a client; expect `player-left`.
5. **Scene boot.** Open the app at 1440×900 with the dev stack running. Expected: isometric plaza, fountain, café, residence, house, playground, trees, street furniture, distant houses/cars, five NPCs, local avatar. Hold W/A/S/D and arrow keys; avatar moves and animates; the fountain and cars animate; the page console is free of uncaught errors.
6. **Camera.** Scroll over the canvas; zoom changes smoothly within `CAMERA_LIMITS`. Use the HUD zoom buttons and reset; the camera snaps back. At a narrow viewport the base zoom changes without clipping the plaza.
7. **HUD anatomy.** Verify the profile/XP top-left, coins/gems top-center, utilities top-right, four nav items left, chat lower-left, three dock cards bottom, zoom stack right, and hint. Click each nav item and each dock card; verify the matching panel opens and the title/subtitle match the i18n values.
8. **Panel and focus lifecycle.** Open settings, press Escape; verify it closes and focus returns to the gear button. Reopen, click the backdrop; verify close. Use Tab only; verify focus stays inside the dialog and the close button is reachable. Repeat for one wide panel (avatar or map). Verify only one panel can be open.
9. **Missions/friends/shop read-only.** Open missions; verify three progress cards, reward labels, disabled claim buttons, and the coming-soon indication. Open friends; verify connected and demo neighbors, textual online/away, and that invite changes only local label plus toast. Open shop; switch all three tabs; verify six items, owned badges, `shop.soon`, and no purchase control.
10. **Home/map.** Open home; switch living/kitchen/bedroom and verify the illustration and room labels; verify edit is disabled with `home.soon`. Open map; verify plaza is current, café/park/home are disabled with `map.soon`, and the player dot moves when the avatar moves in the plaza.
11. **Avatar draft.** Open avatar; change skin, hair, hair color, top, bottom, and shoes; verify the preview changes but the dock/3D avatar do not. Close without saving; verify the saved avatar is unchanged. Reopen, set a 2–20 character name, save; verify dock, 3D avatar, and toast update. Reload; verify the saved appearance/name persist. Reset; verify the draft returns to the default.
12. **Locale.** Switch to English in settings; verify top bar, nav, chat, dock, every opened panel, placeholders, toasts, document title, and `document.documentElement.lang` switch. Reload; verify English persists. Switch back to Spanish; verify full restoration. Check numbers use the active locale.
13. **Local/demo chat.** Stop the game server, reload, and open chat. Verify the localized demo transcript (or empty state), the local-mode banner, and the reconnecting/offline status. Send a message; verify it appears as a self entry and no socket error breaks the UI. Verify inputs longer than 200 characters are constrained.
14. **Online chat/presence.** Start the game server, open two tabs. Verify each roster includes the other, both avatars move smoothly, and a chat message appears once in both tabs. Close one tab; verify the leave notice. Send two messages quickly; verify the localized rate-limit toast. Verify the sender does not get a duplicate local echo.
15. **Performance.** With React DevTools “highlight updates” enabled, move for 5 seconds. Verify the scene/avatar updates but the top bar, dock, and chat do not re-render every frame. Inspect code for `setState`/store writes in `useFrame`: the only allowed write is the throttled `setLocalPosition`. Verify `dpr` is capped and no post-processing was added.
16. **Responsive.** At 1440×900 check the full hierarchy. At 1280px use computed styles to confirm every visible HUD character is ≥12px. At 390×844 check `document.documentElement.scrollWidth === document.documentElement.clientWidth`, verify no clipped dock/nav/chat, and open a panel to confirm the bottom sheet scrolls internally. Verify 44px targets.
17. **Accessibility.** Keyboard-tab through the HUD; confirm visible focus and no traps outside dialogs. Toggle OS reduced motion and verify HUD animations stop. Check body/meta contrast with a contrast tool. Confirm chat/toast live regions and progressbar ARIA values. Confirm status meaning is textual.
18. **Podman cold start.** From a clean checkout with no host Node/pnpm/Postgres/Wrangler, run `podman compose config -q` and `podman compose up --build -d`. Wait for `podman compose ps` to show `db` healthy, `migrate` exited 0, and `web`/`api`/`game-server` healthy. Run `curl -fsS http://localhost:8787/health`, `curl -fsS http://localhost:8788/health`, and `curl -fsS http://localhost:5173/ | grep -q 'id="root"'`; open `http://localhost:5173/` in a browser. Inspect `podman compose logs migrate web api game-server db`. Expected: all health checks pass, the web app loads, and no host toolchain was invoked.
19. **Database bootstrap and RLS.** Inspect `podman compose logs migrate` for the shim, migration, and verification output. Run `podman compose exec db psql -U simsis -d the_simsis -c '\dt public.*'` and query `pg_class.relrowsecurity`/`pg_policies` for `profiles` and `characters`; expect both tables, RLS enabled, the expected own-row policies, triggers, and `public.local_schema_migrations` containing the migration version. Confirm `supabase/migrations/` contains only the production migration and `supabase/local/` is outside it. Run `podman compose run --rm migrate`; expect the migration to be skipped and verification to pass. Run `podman compose down -v`, then `podman compose up --build -d`; expect a clean re-bootstrap.
20. **Secret and i18n scan.** Run `rg -n "SUPABASE_SERVICE_ROLE_KEY|service_role" apps/web apps/web/dist` and expect no output. Inspect `apps/web/src/ui` and scene files for hardcoded prose; only proper nouns, emoji, locale codes, numbers, and café signage are allowed. Build the app and verify the bundle contains no service-role value.
21. **Offline/reconnect.** With the app loaded and the game-server stopped, verify the local/demo state and no crash. Start the server; verify reconnection, roster, and chat. Stop it again; verify the status returns to reconnecting/offline without rapid reconnect loops or application console spam.
22. **Container network smoke.** With the full stack healthy, run `podman compose --profile test run --rm smoke`. Expected: the service checks web, API, and game-server health over the Compose network and completes a WebSocket `join`/`welcome` against `ws://game-server:8788/rooms/plaza:001`. Then open `http://localhost:5173/` in a browser, open a second tab, and verify the browser-to-host room path works through `ws://localhost:8788` with the allowed origin.
23. **Containerized gates and rebuild.** Run `podman compose --profile test run --rm check`; expect all five gates to pass inside the app image. Make a visible source change on the host (for example a label or a scene color), confirm it does not appear until `podman compose up --build -d`, then confirm it appears after the rebuild. Verify no host `node`, `pnpm`, `psql`, or `wrangler` command is required.
24. **Teardown and reset.** Run `podman compose down`; expect containers/network removed and the named DB volume retained. Run `podman compose down -v`; expect the volume removed. Start cold again and verify the migration re-applies. Confirm `podman compose ps` shows no orphaned project containers after each teardown.
25. **CI and production-migration static review.** Verify `.github/workflows/ci.yml` includes the required triggers, read-only permissions, frozen install, all five gates, both container builds, and no deploy/secrets/`pull_request_target`. Verify the production migration remains Supabase-native (real `auth.users`/`auth.uid()`), contains two RLS-enabled tables, `anon` revocation, `authenticated` own-row policies, the locale/appearance checks, updated-at triggers, and no economy/home/friend tables or public policies; confirm no shim SQL is present under `supabase/migrations/`. Because there is no Git remote, record the CI portion as a static check, not an executed run.

## 13. Open questions and assumptions

**Status:** READY. The following are assumptions that do not require a product, architecture, cost, or security decision before implementation.

1. **Missing TASK-002 HUD spec.** `docs/tasks/TASK-001.md` references `docs/specs/TASK-002-hud-panels.md`, which does not exist. This completion spec is self-contained and authoritative for TASK-001's HUD. The Orchestrator should update the task record's Spec link when convenient; no separate HUD spec is required.
2. **Local DB execution is required; production Auth is deferred.** The production migration is executed locally against a pinned plain-Postgres container through the local-only shim. There is no Supabase CLI, project, GoTrue instance, or production Auth in TASK-001. The shim is not production Auth and must never be deployed. If the Orchestrator later requires real Supabase Auth verification, that is a separate phase-4 task with a Supabase project decision.
3. **CI cannot be executed here.** The working tree is not a Git repository and has no remote. The workflow is authored, syntax/format checked, and reviewed statically. The first real push will validate the GitHub Actions run. The full Compose stack is required locally, not in CI.
4. **Branch name.** The CI workflow assumes `main` as the integration branch. If the repository uses another protected branch, update the trigger without changing the checks.
5. **Pinned image tags are verified, not built.** `node:24.23.0-alpine` and `postgres:17.6-alpine` manifests resolve from the public registry in the inspection environment. If a tag disappears, use the nearest explicit patch tag and keep the pin; this is packaging, not a stack change.
6. **Podman tooling is verified, full stack is not.** Podman `6.2.0` is rootless and the `podman compose` provider is Docker Compose `v5.6.0` in this environment. The full cold start, DB volume permissions, rootless port publishing, and container WebSocket path have not yet been run; AC-33 onward is the gate. Do not claim full-stack compatibility until they pass.
7. **Baked source, not bind mounts.** The app image contains source and dependencies. Host edits require `podman compose up --build -d`; this trades hot reload for deterministic clean-checkout startup and no host UID/SELinux bind-mount issues. An optional bind-mount override is out of scope.
8. **Local database credentials are not secrets.** `simsis`/`simsis_local_dev`/`the_simsis` are local-only defaults, bound to `127.0.0.1`, and must never be reused for a hosted database. Compose defaults let a clean checkout run without `.env`; `.env` may override them.
9. **Guest multiplayer scope.** Anonymous guest rooms are development infrastructure. No authentication, ownership, moderation, or production admission control is implemented or claimed. Production security is a later task.
10. **HUD fixture content.** Missions, shop items, friend neighbors, notifications, and demo chat are illustrative prototype content derived from the existing i18n keys and reference. They are not persisted, are not economy state, and do not represent server rewards.
11. **Language codes.** The settings language control uses the locale codes `ES` and `EN` because the dictionary has no separate language-name keys. These are identifiers, not untranslated prose.
12. **Chat demo transcript.** The local/demo transcript uses only the existing `chat.seed.*` keys and proper first names. It is rendered only while the room is offline/connecting/reconnecting with no stored messages, and disappears when a real message exists.
13. **Mobile scope.** The mobile viewport is a visual/responsive requirement plus panel/chat/zoom interaction. Touch movement, click-to-move, and camera rotation are out of scope.
14. **No new dependencies.** If an existing declared dependency cannot resolve its current version, the Implementer should report the exact install error rather than silently adding a replacement package.
15. **Host port conflicts.** Default published ports are 5173, 8787, 8788, and 5432 on `127.0.0.1`. If one is occupied, stop the conflicting process or adjust `POSTGRES_PORT`; changing web/API/game ports requires updating the documented URLs and origin allowlist.
16. **Free-tier limits.** No provider limit is treated as a guarantee. Deployment, load testing, and capacity claims are out of scope and require re-verification of current Cloudflare, Supabase, Brevo, and GitHub terms.
17. **No deployment.** No production URL, account, secret, or provider configuration is part of TASK-001 completion. The local shim and local DB image are not deployable production artifacts.

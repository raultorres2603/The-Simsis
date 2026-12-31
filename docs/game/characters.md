# 03 — Characters

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-29
> **Source of truth:** `packages/game-config/src/palette.ts`, `packages/game-config/src/characters.ts`, `packages/game-types/src/index.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-010-smooth-object-animations.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-059-character-realism.md`, `docs/specs/TASK-062-makehuman-characters.md`
> **Related code:** `apps/web/src/game/makehuman/`, `scripts/makehuman/`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/scene/CharacterModel.tsx`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/scene/characterAnimation.ts`, `apps/web/src/game/scene/characterTint.ts`, `apps/web/src/game/scene/SpeechBubbles.tsx`, `apps/web/src/ui/panels/AvatarPanel.tsx`

> **Player question:** Who lives here, what can I customize, and what do the neighbors do?

> **In this build:** Your avatar is a rigged man or woman with nine appearance fields. You can pick 63
> options in the Avatar panel: two characters, ten hairstyles, eleven facial hair choices, nine eye
> colors and five color groups. Since TASK-062 the bodies, hair, clothes, shoes, hats, glasses and
> jewelry are MakeHuman assets, and the shops sell 318 items. Bags, hood strings and skirts of the
> older runtime garments are covered in [Fallback garments](#fallback-garments-task-059).
> Five named neighbors use the same runtime, and other players appear with the preset and
> colors they sent, wearing what their account has equipped. All of them, remote players included, can sit, stand, and talk; each chat message also
> shows a speech bubble over the author. TASK-003 Phases 3.2–3.5 are implemented and approved by
> independent review (2026-12-05).

## Your avatar

The live player avatar is a rigged GLB character: a man or a woman made with MakeHuman. The runtime fits
each body to about `1.75` world units, plays its clips on a mixer, and tints the named meshes from the
shared palettes. `AvatarModel` still exists as the procedural fallback when an asset cannot load.

The saved and sent value is still `remy` (man) or `kate` (woman). Those were the names of the Mixamo
characters that shipped before TASK-062; the ids stay so that no account changes character.

| Field                | Player-facing label | Options | Notes                                                                                                                         |
| -------------------- | ------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `characterModel`     | Character           | 2       | Man or Woman. The closed union maps to fixed ship paths; it is never used as a URL.                                           |
| `skinTone`           | Skin tone           | 6       | Color swatches with a visible selection ring.                                                                                 |
| `hairStyle`          | Hairstyle           | 10      | Short, Original (the default; a different cut on the man and the woman), Ponytail, Bun, Long, Bob, Afro, Braid, Spiky, Curly. |
| `hairColor`          | Hair color          | 7       | Color swatches.                                                                                                               |
| `topColor`           | Hoodie / top        | 7       | The colour of the default tee or of an equipped garment without its own colour.                                               |
| `bottomColor`        | Pants               | 6       | Color swatches.                                                                                                               |
| `shoeColor`          | Sneakers            | 5       | Color swatches.                                                                                                               |
| `facialHair`         | Facial hair         | 11      | None (default), Stubble, Moustache, Beard and seven more (TASK-062). Uses the hair colour.                                    |
| `eyeColor`           | Eye color           | 9       | Brown (default), hazel, green, teal, three blues, grey, ice (TASK-062). Optional in old saves.                                |
| **Selectable total** | —                   | **63**  | `2 + 6 + 10 + 7 + 7 + 6 + 5 + 11 + 9`.                                                                                        |

The nine fields are stored as a preset string plus integer indexes, not color strings. That keeps
the room payload small and lets the server validate the preset enum and every index before accepting
it. The palette, defaults, and selectable count live in
[`palette.ts`](../../packages/game-config/src/palette.ts) and
[`characters.ts`](../../packages/game-config/src/characters.ts); the count and defaults are code, not
copy. The HUD dock count uses the same `SELECTABLE_AVATAR_OPTION_COUNT` value through
`UNLOCKED_STYLE_COUNT`.

### Bodies, hair and clothes (TASK-062)

- **Bodies:** one MakeHuman man and one woman on the skeletons the animation clips already used, so every
  clip plays unchanged. The skin has a photographic texture that the six skin tones tint, and the
  underwear is painted into that texture, so a garment that fails to load never shows a naked body.
- **Default outfit:** the body file carries a tee, jeans and sneakers in the creator colors.
- **Hair:** each style is a textured mesh with transparent strands. The creator offers ten and the barber
  sells 61. The creator previews the base style and colour. Use My wardrobe to take off an equipped
  barber cut or dye and show the base look in the world. Long hair follows the head
  and no longer swings as the strips of TASK-059 did.
- **Clothes:** one file per item and body, loaded only when somebody wears it. Skin that a garment hides is
  not drawn, a top stays over the waistband, and trousers go into boots or over shoes according to the cut.
- **Movement of clothes** (TASK-096): dresses, skirts, robes, long coats and scarves swing, stop after the body and lie on the legs of
  who sits. Loose hems, sleeves and trouser legs move a little. Low graphics leave them on the body. See [cloth](../technical/character-animation.md#cloth-task-096).
- **Undressing** (TASK-091): only to wash, and the trousers to sit on the toilet. The garments come off one after another and squares of
  skin colour cover the body until it is dressed again. See [the bathroom](systems.md#the-bathroom-task-091).
- **Changing clothes:** the previous outfit stays until the new files are ready. A file that fails
  falls back to the default garment of that slot.

The first TASK-063 batch adds 12 shop options across hair, clothing, footwear and accessories, including a low taper
fade, a textured blouse, motorcycle trousers and a septum ring.

The follow-up adds 50 more options to the same shops, including stage outfits, holiday
accessories, sportswear and additional hairstyles. The performance follow-up adds more fitted options to the
same shops.

The items, names, prices and shops are listed in
[`catalog.json`](../../scripts/makehuman/catalog.json); see
[the build guide](../../scripts/makehuman/README.md) to add one and the
[spec](../specs/TASK-062-makehuman-characters.md) for the design.

### Fallback garments (TASK-059)

Garments and hair built at runtime (`apps/web/src/game/wardrobe/`) remain in the code for a character
model without a MakeHuman body. The shipped man and woman do not use them. Their behavior is in the
[wardrobe spec](../specs/TASK-059-character-realism.md) and the [character rendering
spec](../specs/TASK-061-character-rendering-realism.md).

### Cosmetic slots (TASK-040 slice 40C)

Purchased items sit on top of the creator look. A signed-in account can wear one item per slot, loaded
with the account and changed from the Avatar panel's wardrobe tab (see [HUD](hud.md#avatar-panel)).
Clothes, hair, hats, glasses and jewelry are mapped to their files in
`apps/web/src/game/makehuman/wornVisuals.json` (generated); bags and dyes live in
`apps/web/src/game/cosmetics/cosmeticVisuals.ts`:

| Slot               | How it renders                                                                                                                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| top, bottom, shoes | A fitted MakeHuman garment on the character's own skeleton. Dresses, suits and full outfits are one `top` item that also covers the legs: trousers or a skirt worn under it are kept but not drawn. |
| hairColor          | A dye that overrides the creator hair color on every style.                                                                                                                                         |
| hairStyle          | A barber cut. It wins over the creator hairstyle.                                                                                                                                                   |
| head, face         | A hat, glasses or a mask. A hat covers the hair: what is under it is hidden and what hangs below stays.                                                                                             |
| neck, ears, hands  | Scarves, ties, necklaces, earrings, watches, bracelets and gloves (TASK-062).                                                                                                                       |
| bag                | Rigid parts on the Spine2 bone that swing on a spring (TASK-059).                                                                                                                                   |

Rules: an empty slot keeps the creator look. Items with their own colors ignore the creator palette, the
plain ones take it. Equipment applies to the local player, the studio preview, remote signed-in players
and the NPCs (TASK-060). Names and designs are invented or generic: items that copied brands, films or
superheroes were left out.

Facial hair is part of the appearance, so it follows the account and is visible to other players. It is
drawn on either body in the hair color. Without a saved value an account shows none.

### Preview and saving

The Avatar panel opens at the [wardrobe](systems.md#the-wardrobe-task-087) of the player's home, and nowhere else (TASK-087). It is a character
creator with a studio preview: the actual character, lit by a
neutral stage with a soft ground shadow and a gentle idle animation. The preview applies each selection
as soon as its files are ready, and dragging turns the view freely around the character. A
sun/moon toggle swaps a light or dark studio and is remembered as a local UI preference.

The panel keeps a local draft. Nothing reaches the plaza, the room, local preferences, or a signed-in
account until you choose Save. Discard, the close button, and Escape drop the draft and write
nothing. Save validates the display name, applies the look through the existing store setters, and
lets TASK-031 persistence save it to the account when signed in; signed-out values stay in the local
preferences. If the GLB or WebGL is unavailable, a themed 2D stage stands in without blocking Save.

## Animation and tinting

- **Sources:** each character loads a character GLB plus a separate idle GLB and the shared walking set. The
  body files carry no clip; the man plays `remy-idle.glb` and the woman `kate-idle.glb`. Five shared
  animation-only GLBs add SitDown, Sitting, StandUp, Talking, and SittingTalking. Smaller shared
  Mesh2Motion GLBs add the idle, talking, and greeting variants.
- **Retargeting:** only quaternion tracks are kept. Root translation and scale are dropped, assimp
  helper-node rotations are remapped to the base bone, and unresolved tracks are ignored. This keeps
  the avatar in place and works on both skeletons without Blender.
- **Walking:** a click walks at `1.6` m/s and a double click jogs at `3.4` (TASK-090), with recorded
  starts, stops and turns. Their feet stay where they step. Each person has a way of walking of their own.
- **Faces:** people blink, look around, talk with their lips, smile, laugh, open the mouth for the fork and
  chew. Asleep, their eyes are shut.
- **Working and eating:** hands go to a thing before it moves, close on it and take it with them, and the
  back, the hips, the shoulders and the eyes go with the hands. At a table people lean over the plate, take
  the fork to the mouth with the elbow out, and sit up to chew.
- **Interaction overlays:** SitDown (one-shot) crossfades to a Sitting loop; StandUp (one-shot)
  returns to locomotion. Talking loops for three seconds when standing; SittingTalking loops for
  three seconds while seated, then returns to Sitting. Sit is upper-body-compatible through the
  dedicated seated clip rather than a bone mask. Movement cancels talk and a sit-down transition;
  a stand-up transition completes before movement resumes.

## Variety and movement

Characters do not all do the same thing. Every few seconds each one may relax, fold their arms, put a
hand on their hip, shake off, or glance to a side; while seated they lean back or forward and look
around; asleep they turn from their back to their side or curl up; talking and waving have more than
one gesture. While they carry or eat something the arm poses pause, so the hands stay on the item. Each client works this out from the character
and the clock, so players see the same thing without any extra messages. Walking now speeds up and
slows down, and the body leans into turns. Details:
[Character animation](../technical/character-animation.md).

## Sit and talk animations

The sit flow is driven by the shared bench catalog and the room's action validation:

| Moment                             | Animation      | What the player sees                                               |
| ---------------------------------- | -------------- | ------------------------------------------------------------------ |
| Sit selected, walking to the seat  | Idle/Walk      | The avatar uses the existing A\* follower to the contact point.    |
| Approach reached                   | SitDown        | Shins touch the bench; settles only during source `1.8–2.9 s`.     |
| SitDown transition complete        | Sitting        | Looping seated idle at the catalog seat centre.                    |
| Movement during sit-down           | Idle/Walk      | Sit-down cancels at the current XZ; `stand` frees the server seat. |
| Movement or click while seated     | StandUp        | Rises in place, then the short contact step during `1.2–2.4 s`.    |
| StandUp complete                   | Idle/Walk      | A queued click target starts; held movement keys resume.           |
| Right-click another seat or a door | StandUp        | Only stands up: ask again after it.                                |
| Chat sent while standing           | Talking        | Three-second loop, then back to locomotion.                        |
| Chat sent while seated             | SittingTalking | Three-second loop, then back to Sitting.                           |

The server owns seat occupancy: two players cannot share a seat, a seated player cannot be pushed,
and the seat is freed when the player stands or disconnects. Remote guests receive the same anchor
and source phase from the shared catalog; a remote Talk that arrives during an object transition waits
and then plays only its remaining fresh time. A late joiner whose position matches a seat starts
directly in the Sitting loop instead of replaying SitDown, and a stale stand action with no active
transition does not replay an exit clip. A small armchair badge in the name tag marks a seated
character without adding a second floating overlay.

### Contact-based sit and stand motion

The walk ends at a **contact point** derived from the bench front face plus the character's measured
shin depth (about `0.34` units from the seat centre), not a fixed 0.8–1.8-unit stand-off. The clip
starts only when the follower is within `0.05` of that contact, so the shins touch the bench. The
measured source Hip tracks in `sit-down.glb` and `stand-up.glb` set the timing windows; the runtime
stores them in the action profile and scales them by `loadedClip.duration / sourceDuration`.

- **SitDown (source 4.433333 s, visible end 2.9 s).** XZ equals the contact through source `1.8 s`,
  moves the short contact-to-seat distance only during `1.8–2.9 s`, and equals the seat after
  `2.9 s`. Total XZ travel is at most `0.35` units. The vertical offset follows the same window,
  from standing to `surfaceHeight + hipClearance`; most of the visible motion is the vertical settle.
- **StandUp (source 4.833333 s, visible end 2.4 s).** XZ equals the seat through source `1.2 s`,
  takes the short contact step only during `1.2–2.4 s`, and finishes at the contact. Total XZ travel
  is at most `0.35` units. The seated vertical offset lifts only during `0.8–1.9 s`.
- **LieDown (source 5.733333 s, visible end 4.5 s, TASK-055).** XZ moves to the bed during
  `1.0–2.25 s`, while the source Hip slides back; the hips lower and the body turns its head to the
  headboard during `1.0–4.0 s`, while the clip lies back.
- **WakeUp (source 5.733333 s, visible end 4.733 s).** The lie-down clip played backwards: the body
  sits up and turns from `1.733 s` and steps off the bed during `3.483–4.733 s`.

Rotation continues its shortest-arc interpolation across the visible transition. The settle easing
is a smooth cubic whose peak velocity factor is `1.5`, so the measured `0.34`-unit contact travel
stays far below the `0.17`-unit per-50 ms step budget.

A click target or held movement key is queued during StandUp and starts only after its visible end.
A left click while seated records that destination as the queued target. A right click on another seat
or on a door while seated only stands the character up; ask again after standing.

Sitting down can be interrupted. If the player moves or clicks during the settle, the transition
cancels at its current XZ, the client sends the anchor's release action (`stand`) to free the server
seat, and the client never snaps back or forward. When the current point is inside the furniture
footprint, it first follows the catalog's current-point → contact recovery segment at normal Walk
speed, then applies the latest destination. The server remains authoritative: it holds the seat from
the entry broadcast until the release broadcast, ignores movement while seated, and places the
authoritative stand position on the contact point immediately.

Remote guests run the same contact/window sampling from their `player-action` broadcast. The resolved
transition carries the anchor, so an exit still has its geometry after the occupancy flag clears; the
server-parity collision circle stays on the seat until the stand starts.

### Measured body envelope and seated legs

The character collider is no longer the guessed `0.34` disc. A runtime `THREE.Box3` measurement of
the two earlier Mixamo presets reported a Box3 half-depth of `0.176` / `0.187`, a front shin plane
of about `0.09`, and a torso/shoulder half-width of about `0.22`. The shared game-config constants
use a two-circle facing-aware standing shape (`0.22` half-width, `0.08` walking radius) and a
`0.09` contact shin depth. The seated pose separately measures a hip → foot XZ reach of `0.557`
(rounded to `0.56`). The MakeHuman bodies measure `0.52` (woman) and `0.64` (man), inside the same shape; another player is blocked by the seat circle plus a forward leg circle of radius
`0.18`, so walking through the seated shins is rejected. The nav grid, client prediction, and room
clamp consume the same constants.

## Speech bubbles

Every chat message creates a bubble over its author for all clients:

- The bubble uses the exact user text, a glass background, a downward tail, and a maximum width of
  300 px.
- It fades in over 200 ms, stays for five seconds, and fades out over 200 ms.
- Each player has at most two bubbles; the newest is closest to the head, and the displaced oldest
  fades out rather than disappearing in one frame.
- Local bubbles follow the local avatar; remote bubbles follow the interpolated remote position and
  disappear with the character at LOD distance.
- The bubble is decorative (`aria-hidden`); the chat log is the accessible source of the message.
- **Tinting:** skin, hair and the default outfit have neutral textures that the palette color
  multiplies. Each eye color is its own iris texture.
- **Live updates:** saving a color change re-tints the mounted GLB without reloading it. Changing
  Man to Woman loads the other body and shows the procedural fallback while the new files resolve.

## The neighbors

Five named NPCs stand in fixed places. They use the same rigged runtime as the player and cycle
through the standing idle variants; they are scenery with emoji bubbles, not quest givers or simulated residents. Their names appear
in the Friends panel. Three have emoji bubbles; none has dialogue, pathfinding, schedules, or needs.

| Neighbor | Preset | Where they stand               | Bubble | What they do today                                                         |
| -------- | ------ | ------------------------------ | ------ | -------------------------------------------------------------------------- |
| Laura    | Woman  | Southwest of the fountain      | 👋     | Stands with a fixed rotation and plays the idle animation.                 |
| Carlos   | Man    | Southeast of the fountain      | 😎     | Stands with a fixed rotation and plays the idle animation.                 |
| Marta    | Woman  | East of the fountain           | —      | Stands with a fixed rotation and plays the idle animation.                 |
| Sofía    | Woman  | West of the fountain           | ☕     | Stands with a fixed rotation and plays the idle animation.                 |
| Diego    | Man    | Southeast, near the playground | —      | Stands at `0.82` scale with a fixed rotation and plays the idle animation. |

Their positions, rotations, appearance presets, bubbles, and Diego's scale are defined in
[`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx). They are not colliders; you can walk
through them.

Each neighbor wears a fixed outfit from the shop catalog, defined in
[`npcOutfits.ts`](../../apps/web/src/game/scene/npcOutfits.ts), and Carlos has a beard. The clerks in
the shopping centre are dressed from the same file; Nico has stubble and Bruno a moustache. The outfits are configuration only: NPCs own
nothing and prices are unaffected.

The Friends panel lists the same five demo neighbors with matching presets, plus any connected
guests. Those rows are fixtures except for connected guests. An invite changes a local button label
and shows a toast; it sends nothing and persists nothing.

## Remote guests

When another player joins, the server sends a `player-joined` message with their name, appearance,
position, rotation, and moving flag. `characterModel` travels inside the existing appearance object;
that message type predates equipment. The client renders the selected
preset, interpolates movement between network snapshots, and derives Idle/Walk/Run from the moving
flag and the speed it sees.
A profile update that changes Man to Woman swaps the model without a reconnect.

A signed-in player's outfit comes from the server, which reads the account's stored equipment
(TASK-060, protocol 4). It arrives with `welcome` or a following `player-equipment` message and
updates while the player is connected. Guests own nothing, so they wear the default garments.

Remote avatars are removed when the player leaves or the connection drops. There is no persistence,
so a returning guest starts a new session with the name and appearance their browser sends again.

## Distance detail and the character cap

The local player always renders at full detail. Non-local characters use the graphics tier's distance
LOD and count cap:

| Tier   | Full detail up to | Low silhouette up to  | Cap (including local player) |
| ------ | ----------------- | --------------------- | ---------------------------- |
| Low    | Never             | Always (capsule only) | 5                            |
| Medium | 20 units          | 35 units              | 10                           |
| High   | 20 units          | 35 units              | 15                           |
| Ultra  | 25 units          | 45 units              | 20                           |

Distance changes use a 2-unit hysteresis and are sampled four times per second. Beyond the low
distance, the character is hidden. Hidden characters do not show their labels: guest name tags and
neighbor speech bubbles. The tier cap is applied nearest-first: the local player occupies one slot,
and only the nearest `cap - 1` NPC/remote candidates are drawn; cap-excluded characters are not
rendered and their labels are hidden. Independently of the tier, the scene never renders more than
nine remote guests because the room admits at most ten players.

A missing or corrupt character, idle, walk, or run GLB falls back to the procedural avatar for that
slot, so the scene never shows a gap. Restoring the file and reloading recovers the GLB.

## The character pipeline

TASK-003 Phase 3.1 is approved: it added the manifest, loaders, attribution, verifier, and dev-only
probe. The character-selection extension and Phases 3.2–3.5 are implemented on branch
`animations-characters` and approved by independent review on 2026-12-05.

At that point the shipped set was fourteen optimized GLBs: the Mixamo characters Remy and Kate
(replaced by the MakeHuman bodies in TASK-062), separate idle, walk, and run clips for each, and the shared `wave.glb`, `sit-down.glb`, `sitting.glb`,
`stand-up.glb`, `talking.glb`, and `sitting-talking.glb` animations. The raw Mixamo FBX sources remain
in the ignored `assets-src/` tree and are not tracked or shipped. The current TASK-019 asset tree is
76 files / 16,750,970 bytes, within its 5 MiB per-file and 20,719,182-byte effective total cap. Raw
source history still contains about 124 MB from earlier commits; removing it would require a
destructive rewrite that is not authorized. Those counts are from before TASK-057, which added eight
compact variant clips (see [Assets and licensing](../technical/assets-licensing.md)).

### Wave animation

The local and remote avatars can play a one-shot Wave emote. The Wave clip is loaded from the
shared `/assets/models/animations/wave.glb` file (shared by both characters), played once with
`LoopOnce` and a 0.2 s crossfade, then returns to Idle/Walk/Run. Movement cancels the Wave
immediately and crossfades to the resolved locomotion clip. A new accepted wave restarts the clip.

A Wave trigger carries the client observation time and is arbitrated every frame from refs:

- It is eligible to start for `500 ms` after the client accepts the emote into the store.
- A revision already present when the renderer first mounts starts when it is still fresh; the
  consumed revision begins at zero, so the primary mount-time swallow cannot happen.
- While fresh but temporarily blocked by an active object/talk overlay, an unloaded clip, or low
  LOD, the revision stays pending. It may start when the block clears inside the window; otherwise it
  expires and is consumed without playback.
- A Wave received while moving is dropped, not deferred. A newer Wave replaces an older pending one.
- A stale revision never replays on a later LOD return or remount.

Late joiners and reconnects do not replay a previous wave. The Wave asset loads inside a nested error
boundary; if `wave.glb` is missing or corrupt, the character still renders Idle/Walk/Run and only the
Wave action is disabled. An already-playing Wave is stopped when the sit/stand/talk overlay starts,
so a full-body Wave never blends with Sitting or Talking. NPCs never load the Wave overlay or run a
Wave action. The HUD Wave button is `aria-disabled` while seated or during those overlays.

> **Saved appearance:** Your account stores the appearance you save and the items you equip.
> Signing in on another browser restores them. Edits you discard in the creator stay local.

> **Next season:** More hairstyles, outfits, faces, body types, accessories, more emotes, and NPC
> schedules are later work. The current build ships two bodies, ten creator hairstyles, the
> shop wardrobe and the Wave emote, not body shapes or an emote library.

## Related sources

- [`palette.ts`](../../packages/game-config/src/palette.ts) — appearance fields, palettes, defaults,
  and the selectable option count. Code wins.
- [`characters.ts`](../../packages/game-config/src/characters.ts) — the closed `remy`/`kate` union, label
  keys, default, and guard.
- [`game-types`](../../packages/game-types/src/index.ts) — the required `AvatarAppearance` contract.
- [`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx) — local, NPC, and remote character
  integration, LOD, and the nearest-first cap.
- [`CharacterModel.tsx`](../../apps/web/src/game/scene/CharacterModel.tsx) — GLB rendering, mixer,
  tinting, fallback, and the low-detail silhouette.
- [`CharacterActionOverlay.tsx`](../../apps/web/src/game/scene/CharacterActionOverlay.tsx) — sit,
  stand, and talk clip loading, looping, and transitions.
- [`SpeechBubbles.tsx`](../../apps/web/src/game/scene/SpeechBubbles.tsx) — bubble fade, stack, and
  per-player cap.
- [`characterAnimation.ts`](../../apps/web/src/game/scene/characterAnimation.ts) — clip selection,
  action mapping, and rotation-only retargeting.
- [`characterTint.ts`](../../apps/web/src/game/scene/characterTint.ts) — mesh classification and
  per-mesh tinting.
- [`Avatar.tsx`](../../apps/web/src/game/scene/Avatar.tsx) — procedural fallback, name tag, and
  speech bubble.
- [`AvatarPanel.tsx`](../../apps/web/src/ui/panels/AvatarPanel.tsx) — character selector, color
  controls, hairstyle picker, preview, and save.
- [`makehuman/`](../../apps/web/src/game/makehuman/) — loading, fitting and swapping the MakeHuman looks.
- [`wardrobe/`](../../apps/web/src/game/wardrobe/) — TASK-059 fallback garments, hair cards, spring bones
  and the secondary-motion budget.
- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — player-facing labels for every field.
- [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — approved appearance
  contract and runtime.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md) — phase boundary and pipeline approval.
- [TASK-003 task record](../tasks/TASK-003.md) — current implementation and review status.
- [Character-selection evidence](../reviews/TASK-003/character-selection-evidence.md) — commands,
  hashes, and screenshots.

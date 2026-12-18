# TASK-062 — MakeHuman characters and wardrobe

## 1. Title and status

- **Title:** Replace the Mixamo characters Remy and Kate with MakeHuman bodies, hair and clothes
- **Spec path:** `docs/specs/TASK-062-makehuman-characters.md`
- **Status:** implemented on branch `feature/makehuman-characters`. Not merged, not deployed.
- **Dependencies:** TASK-040 (shop), TASK-057 (animation variants), TASK-059 (wardrobe), TASK-060
  (equipment sync), TASK-061 (character rendering).

## 2. Context

The two Mixamo characters had one body, one haircut and one outfit each, welded together. Every garment
and hairstyle had to be generated in code around them. The user approved changing both for MakeHuman
characters, starting with 10 hairstyles, 20 garments, jewelry, skins and eyes, and then the rest of the
collected library if those worked.

## 3. Goal

Players keep their account, purchases and animations, and see a MakeHuman man or woman who can wear real
modelled hair, clothes, shoes, hats, glasses and jewelry.

## 4. Non-goals

- New animations, body shapes or ages.
- Hair simulation on the new hair.
- Uploading items, trading, or paying with real money.
- Deleting the runtime garments of TASK-059. They remain as a fallback; removal is a later, approved step.

## 5. Acceptance scenarios

1. **Given** an account from before the change, **when** it signs in, **then** it keeps its character
   choice, colors, owned items and prices, and every owned item is visible on the new body.
2. **Given** the Avatar panel, **when** the player changes body, hair, beard or eye color, **then** the
   preview updates when the selected files are ready, and Save stores the base appearance. The
   creator previews base hair even with a barber cut or dye equipped. The wardrobe previews the equipped
   cut and dye.
3. **Given** a shop, **when** the player buys a dress, **then** the server charges it once, the character
   wears it, the trousers are not drawn under it, and it is still worn after a reload.
4. **Given** a hat and long hair, **then** no hair goes through the hat and the rest stays visible.
5. **Given** a garment that cannot load, **then** the default one shows; the body is never undressed.
6. **Given** another player in the room, **then** both see each other's items, including the new slots.
7. **Given** any graphics level, **then** the frame rate stays within the limits in the
   [evidence](../reviews/TASK-062/evidence.md).

## 6. Design

- **Skeleton:** the new bodies carry the node names, hierarchy and rest rotations of the previous ones
  (`scripts/makehuman/rig.mjs`). No clip is converted again.
- **Files:** one GLB per body; one unskinned GLB per item and body; textures shared by both. Files load
  only when worn by somebody on screen.
- **Layers:** each item records which body vertices it covers, how high a boot shaft goes, where a hem
  ends, and if a coat is open. The client uses that to hide skin, cut trousers at boots, keep tops over
  the waistband and tuck hair under hats (`apps/web/src/game/makehuman/`).
- **Looks:** `wornLooks.ts` turns appearance and equipment into a list of files; `useCharacterLook.ts`
  loads them and swaps them in one step.
- **Catalogue:** `scripts/makehuman/catalog.json` is the single source of the items, and generates the shop
  data, names, credits and SQL seed.
- **Slots:** `neck`, `ears` and `hands` are new. A dress or suit is a `top` item that also covers `bottom`.
- **Appearance:** `eyeColor` (optional, 0 to 8) is new. `hairStyle` grows to 10 and `facialHair` to 11
  values; the existing indexes keep their meaning.

## 7. Compatibility and migration

- Ids `remy` and `kate`, the 30 existing item ids, their prices and the saved indexes are unchanged.
- Both migrations only add: three nullable columns, wider checks, 288 rows.
- `PROTOCOL_VERSION` is 5. Order: migrations, game server, web client, close together. The reason is in
  [Networking](../technical/networking.md#protocol-v2).
- Rollback: deploy the previous game server and web client. The columns and rows can stay. The previous
  client refuses equipment with the three new keys, so also restore the previous `shop_equipment_json`,
  `purchase_items` and `set_equipment` functions in a new migration.

## 8. Test plan

`pnpm check`; `node scripts/makehuman/build-catalog.mjs --check`; `node scripts/verify-assets.mjs`;
`scripts/verify-local-supabase.sh`; Compose `check` and `smoke`; a real purchase on desktop and mobile;
matched FPS benchmarks against `main`. See [Testing](../technical/testing.md).

## 9. Known limits

- Long hair does not swing.
- Some fitted items show small gaps in extreme poses, for example behind the festive cap.
- All feet are flat, so there are no high heels.

## 14. Documentation impact

- Documentation required: yes
- Engineering Manual: `docs/technical/{architecture,networking,persistence,testing,rendering-performance,assets-licensing,mesh2motion-workflow}.md`,
  `scripts/makehuman/README.md`, `THIRD_PARTY_NOTICES.md`.
- Game Codex: `README.md`, `docs/game/{README,characters,hud,controls,systems,vision,art-bible,roadmap}.md`.

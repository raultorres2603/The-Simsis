# TASK-060 — Equipped Outfits for Remote Players and NPCs, Facial Hair

## 1. Title and task ID

- **Title:** TASK-060 — Equipped Outfits for Remote Players and NPCs, Facial Hair
- **Task ID:** TASK-060
- **Spec path:** `docs/specs/TASK-060-outfit-sync-facial-hair.md`
- **Status:** approved; same branch and pull request as TASK-059 (owner's instruction).
- **Dependencies:** TASK-059 (wardrobe runtime), TASK-040 (catalog, ownership, equipment),
  TASK-031 (appearance persistence), TASK-055 (service-role path of the game server).

## 2. Context

The room broadcasts `appearance` only, so remote players wear default garment builds. NPCs do
the same. `AvatarAppearance` has no facial hair field. Equipment already lives in
`public.character_equipment`, written only by `set_equipment` and `purchase_items`, which enforce
ownership and slot.

## 3. Goal

1. Other players see a signed-in player's equipped shop items, live.
2. NPCs wear fixed outfits built from existing catalog items.
3. Players can pick stubble, a moustache or a beard.

## 4. Outfit sync (decision)

The browser never sends item ids. The game server reads the verified account's stored equipment
with the service key and broadcasts it.

This replaces the task record's first idea ("the client sends ids and the server validates
them"): reading the stored row needs no item validation against ownership, because the database
already enforced it, and leaves nothing to spoof.

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as PlazaRoom
  participant D as Database
  B->>R: join
  R->>D: shop_equipment_json(account) [service_role]
  R-->>B: player-equipment (to everyone)
  B->>D: set_equipment / purchase_items
  B->>R: equipment-changed (no payload)
  R->>D: shop_equipment_json(account)
  R-->>B: player-equipment (to everyone, if changed)
```

- `PROTOCOL_VERSION` 3 → 4.
- Client → server: `{ type: 'equipment-changed' }`. No fields.
- Server → client: `{ type: 'player-equipment', playerId, equipment }`.
- `PlayerState.equipment?` carries it in `welcome` for late joiners.
- Guests, and servers without `SUPABASE_SERVICE_ROLE_KEY`, send no equipment: default builds.
- The server maps the row through the catalog (`catalogEquipment`): an unknown id or an id in the
  wrong slot becomes `null`.
- One load updates every socket of the same account. A read older than the one shown is dropped.
- Rate limit per socket: burst 5, one per second. Excess messages are dropped. The client waits
  1 s after the last change before it sends.
- Database: one migration that grants `EXECUTE` on the existing `shop_equipment_json(uuid)` to
  `service_role` explicitly. No table, column or policy change.

## 5. NPC outfits

Config only: `equipment` on the NPC definition, ids from `SHOP_ITEMS`. A test rejects an unknown
id or a wrong slot. Shop prices, ownership and economy do not change.

## 6. Facial hair

- `appearance.facialHair`: 0 none, 1 stubble, 2 moustache, 3 beard. Optional in the type;
  validation and `normalizeAppearance` default it to 0, so old saves load unchanged.
  `characters.appearance` is `jsonb`: no migration.
- Both Remy and Kate can pick it. The colour follows the hair colour, including a dye.
- Geometry is built from the character's own face triangles (located from the nose tip and chin of
  each model), skinned with the same weights, so it follows the head in every clip:
  - stubble: a thin shell with a dotted alpha texture;
  - moustache and beard: hair cards on top of a denser shell.
- Card count follows the tier's `hairCardDensity`. Geometry is cached per model, style and tier.

## 7. Scope boundaries

Out of scope: new shop items, price or economy changes, facial hair as a shop item, new
dependencies, deployment.

## 8. Requirements

| ID  | Requirement                                                                             |
| --- | --------------------------------------------------------------------------------------- |
| R1  | A second signed-in player sees the first player's equipped items on join and on change. |
| R2  | No client message can set another account's, or an unowned, item on any player.         |
| R3  | `anon` and `authenticated` cannot execute `shop_equipment_json`.                        |
| R4  | Without a service key or for guests, the room works as before.                          |
| R5  | NPC outfits use only catalog ids in their own slot.                                     |
| R6  | Facial hair is selectable, persists across reload, and is visible to others.            |
| R7  | Old saved appearances and old socket attachments load without error.                    |
| R8  | es and en strings are complete.                                                         |
| R9  | No frame-rate regression beyond noise on Low and Medium; cost on High/Ultra reported.   |

## 9. Verification

- Unit tests: validation, `sanitizeEquipment`, equipment store, room (join, notify, rate limit,
  superseded load, same-account sockets, guest, no key), room store, facial hair geometry,
  NPC outfit config, persistence of `facialHair`.
- `supabase/local/verify.sql` grant checks on the local stack (R3).
- Real two-account session on the local stack with screenshots (R1, R6).
- Matched before/after FPS benchmark (R9).
- `npx pnpm check`, independent review (security, schema and protocol triggers), PR CI.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** protocol 4 with two messages, a new server read grant, facial hair and NPC outfits.
- **Game Codex:** `docs/game/characters.md` and any page that states the creator option count — update
- **Engineering Manual:** `docs/technical/networking.md`, `docs/technical/persistence.md` — update
- **ADRs:** none — same stack, server authority and security model
- **Templates/governance:** none

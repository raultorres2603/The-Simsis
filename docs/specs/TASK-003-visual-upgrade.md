## 1. Title and task ID

- **Title:** TASK-003 — Visual Fidelity Upgrade
- **Task ID:** TASK-003
- **Spec path:** `docs/specs/TASK-003-visual-upgrade.md`
- **Status:** READY for implementation
- **Inspected state:** working tree on 2026-12-05. TASK-001 approved and verified. All scene components are procedural (Three.js primitives + canvas textures). No GLB assets, no post-processing, no LOD, no graphics settings UI.

## 2. Context

TASK-001 delivered a playable isometric plaza prototype:

- **Scene:** All geometry is procedural — `RoundedBox`, `capsuleGeometry`, `sphereGeometry`, `coneGeometry`, `icosahedronGeometry`, `cylinderGeometry`, `boxGeometry`. Buildings (Café, Residence, House) are constructed from dozens of primitives. Trees are icosahedrons on cylinders. Fountain is stacked cylinders with animated water droplets.
- **Textures:** Canvas-generated at 256px (grass) and 512px (pavement), no PBR maps (no normal, roughness, AO).
- **Lighting:** ambient + hemisphere + 2 directional lights, single 2048×2048 shadow map, no environment map, no SSAO, no post-processing.
- **Avatar:** `AvatarModel` (384 lines) is a procedural humanoid built from capsules, spheres, and rounded boxes. Animation is `useFrame` sin/cos limb swing — idle breathing and walk gait only. No skeleton, no GLB, no retargeting.
- **Renderer:** `Canvas` with orthographic camera at `[23, 27, 23]`, zoom 48, DPR capped at 1.75, `shadows="soft"`, no post-processing, fog at near 55 / far 115.
- **Performance:** Targets 60fps on integrated GPU. No per-frame React state. Movement at 10Hz, chat on submit. 8KiB wire cap, 750ms chat cooldown.
- **Networking:** WebSocket protocol v1, `PlayerState` with position/rotation/moving/appearance. No animation state in the protocol.

The visual result is functional but toy-like. The art direction (`docs/art-direction.md`) calls for "stylized realism: readable proportions, expressive faces, detailed clothes and props" with "warm late-afternoon sun, soft long shadows, cool sky bounce, controlled saturation." The reference image (`docs/reference/plaza-style.webp`) shows dense, detailed environments with PBR materials, proper lighting, and human-like characters.

**TASK-003 bridges this gap** by introducing free CC0/CC-BY GLB assets, PBR textures, a rigged character system with Mixamo animations, enhanced lighting with an HDR environment map, post-processing, configurable graphics settings, and aggressive performance optimization — while preserving the existing architecture, server authority, networking contract, HUD, and i18n.

## 3. Goal

Upgrade the visual fidelity of the plaza scene to match the approved art direction's stylized-realism target, using a hybrid approach of free licensed GLB assets and procedural enhancements. Deliver configurable graphics settings (Low / Medium / High / Ultra) that allow the scene to scale from 30fps on integrated GPUs to 60fps on discrete GPUs. Replace the procedural avatar with a Mixamo-rigged humanoid with idle / walk / run / sit / wave animations. Maintain all existing game logic, server authority, networking, HUD, and i18n unchanged.

The result is a visually richer prototype foundation, not a production art pipeline.

## 4. Functional requirements

### 4.0 Cross-cutting invariants

- **No architecture changes.** Keep React, TypeScript, Vite, Three.js, React Three Fiber, Cloudflare Workers, Durable Objects, and Supabase. Do not add Redis, Colyseus, Oracle Cloud, or a Node game server.
- **No paid services or assets.** Every GLB model, texture, HDR environment map, and font must be CC0, CC-BY (with attribution), or from Mixamo's free license (free for personal and commercial use with an Adobe account, no payment card required). No paid asset marketplaces. No paid CDN.
- **Server authority.** Do not change position validation, room admission, chat rate limits, movement clamping, or any server-side logic. The wire protocol stays at v1.
- **No new WebSocket message types.** Animation state is derived client-side from the existing `moving` boolean and position delta. If a new message type is genuinely needed (e.g., emote triggers), it must be proposed as a protocol extension and approved before implementation. For TASK-003, animation is a purely client-side concern.
- **No per-frame React state.** Keep high-frequency positions in refs and `useFrame`. React state updates remain UI events and the existing throttled minimap sample.
- **Preserve the store contract.** `useGameStore` and `useRoomStore` keep their existing shape. Add a new `graphicsSettings` field and `setGraphicsSettings` action; do not restructure existing fields.
- **i18n for all new user-facing copy.** Graphics settings labels, descriptions, and tooltips go through `@the-simsis/game-config` i18n. Spanish default, English complete.
- **Preserve world coordinates and colliders.** `WORLD_BOUNDS`, `COLLIDERS`, `FOUNTAIN`, `PLAYER_RADIUS`, `PLAYER_SPEED`, and `moveWithCollision` remain unchanged. Assets are placed to match the existing coordinate system.
- **Attribution.** Every third-party asset is listed in `THIRD_PARTY_NOTICES.md` with name, source URL, license, and copyright holder.

### 4.1 Asset inventory and sources

#### 4.1.1 Character rigs — Mixamo

Mixamo (https://www.mixamo.com) provides free rigged humanoid characters and animations. An Adobe account is required but no payment card.

**Base character:** Use the "X Bot" or "Y Bot" character from Mixamo as the development reference, but ship a CC0 alternative to avoid any licensing ambiguity. The recommended primary source is:

| Asset                     | Source                                                 | License                                         | Poly count        | Notes                                        |
| ------------------------- | ------------------------------------------------------ | ----------------------------------------------- | ----------------- | -------------------------------------------- |
| Humanoid base mesh        | Mixamo "X Bot" / "Y Bot"                               | Mixamo License (free, commercial use permitted) | ~7,500 tris       | FBX → GLB conversion required                |
| Alternative: CC0 humanoid | Sketchfab CC0 search or self-modeled low-poly humanoid | CC0                                             | ~5,000–8,000 tris | Fallback if Mixamo licensing is unacceptable |

**Retargeting strategy:** All Mixamo animations use the standard Mixamo skeleton. The shipped character mesh must use the same skeleton (or a compatible one) so animations can be applied without per-bone remapping. If a custom mesh is used, retarget once in Blender using the Mixamo rig as source and the custom rig as target, then bake and export as GLB.

**Required animations (from Mixamo library):**

| Animation | Mixamo search term          | Usage                                                                          |
| --------- | --------------------------- | ------------------------------------------------------------------------------ |
| Idle      | "Idle" or "Breathing Idle"  | Default standing state                                                         |
| Walk      | "Walking" or "Walk Forward" | `moving === true`, speed < run threshold                                       |
| Run       | "Running"                   | `moving === true`, speed >= run threshold (future; derive from position delta) |
| Sit       | "Sitting Idle" or "Sitting" | Future interaction; load and clip but do not trigger in TASK-003               |
| Wave      | "Waving" or "Wave"          | Future emote; load and clip but do not trigger in TASK-003                     |

Animations are imported as GLB with embedded animation clips. The client selects clips by name and cross-fades between them using `THREE.AnimationMixer`.

**Animation state machine (client-side only):**

```
         ┌──────────┐
    ┌───►│   Idle   │◄──── not moving
    │    └────┬─────┘
    │         │ moving === true
    │    ┌────▼─────┐
    │    │   Walk   │──── speed < run threshold
    │    └────┬─────┘
    │         │ speed >= run threshold
    │    ┌────▼─────┐
    └────┤   Run    │
         └──────────┘
```

Sit and wave clips are loaded but remain unused until a future task adds interaction/emote triggers. The state machine reads the existing `MotionState.moving` boolean and computes speed from position delta between frames.

#### 4.1.2 Buildings and structural props

Prefer CC0 assets from the following sources. Each asset must be verified for license before download.

| Asset class          | Source                                                        | License | Target poly count | Count        |
| -------------------- | ------------------------------------------------------------- | ------- | ----------------- | ------------ |
| Café building        | Kenney "Urban Planning Kit" or Sketchfab CC0                  | CC0     | 2,000–4,000 tris  | 1            |
| Apartment/residence  | Kenney "Urban Planning Kit" or self-assembled from primitives | CC0     | 3,000–6,000 tris  | 1            |
| House                | Kenney "Urban Planning Kit" or Sketchfab CC0                  | CC0     | 1,500–3,000 tris  | 1            |
| Fountain             | Sketchfab CC0 "fountain" or Kenney                            | CC0     | 1,000–2,500 tris  | 1            |
| Playground equipment | Kenney "Playground Kit" (CC0)                                 | CC0     | 500–1,500 tris    | 2–3 pieces   |
| Benches              | Kenney "Urban Planning Kit"                                   | CC0     | 200–400 tris each | 4–6          |
| Street lamps         | Kenney "Urban Planning Kit"                                   | CC0     | 150–300 tris each | 6–8          |
| Fences / walls       | Kenney "Urban Planning Kit"                                   | CC0     | 100–200 tris each | 4–6 segments |

**Fallback strategy:** If a suitable CC0 building asset is not found, the existing procedural building remains in place and receives enhanced PBR materials (albedo texture, normal map, roughness map) instead of a mesh replacement. The spec does not require every building to be replaced — only that the overall scene quality improves to match the art direction.

#### 4.1.3 Vegetation and nature

| Asset class         | Source                                                   | License          | Target poly count | Count   | Instanced?      |
| ------------------- | -------------------------------------------------------- | ---------------- | ----------------- | ------- | --------------- |
| Cherry blossom tree | Sketchfab CC0 or Kenney "Nature Kit"                     | CC0              | 800–2,000 tris    | 3–4     | No (hero trees) |
| Generic shade tree  | Kenney "Nature Kit" or Poly Pizza                        | CC0              | 500–1,200 tris    | 5–6     | No              |
| Bush cluster        | Kenney "Nature Kit"                                      | CC0              | 200–500 tris      | 7–10    | No              |
| Flower bed          | Procedural (instanced planes with flower albedo + alpha) | N/A (procedural) | 2 tris per flower | 40–80   | Yes             |
| Grass tufts         | Procedural (existing instanced cones, upgraded material) | N/A (procedural) | 2 tris per tuft   | 120–200 | Yes             |
| Ground cover        | Procedural (existing grass texture, upgraded to PBR)     | N/A (procedural) | N/A               | 1 plane | N/A             |

#### 4.1.4 Textures

All textures are either from CC0 sources or procedurally generated with enhanced quality.

| Texture type          | Resolution by setting                        | Source                                              | Notes                           |
| --------------------- | -------------------------------------------- | --------------------------------------------------- | ------------------------------- |
| Ground albedo (grass) | Low 512 / Med 1024 / High 1024 / Ultra 2048  | Procedural canvas (upgraded) or ambientCG CC0 grass | Tiling, PBR set                 |
| Ground normal         | Low: none / Med 512 / High 1024 / Ultra 2048 | Procedural or ambientCG                             | Adds surface detail             |
| Ground roughness      | Low: none / Med 256 / High 512 / Ultra 1024  | Procedural                                          | Controls shininess variation    |
| Pavement albedo       | Low 512 / Med 1024 / High 1024 / Ultra 2048  | Procedural canvas (upgraded) or ambientCG           | Tiling brick/stone pattern      |
| Pavement normal       | Low: none / Med 512 / High 1024 / Ultra 2048 | Procedural or ambientCG                             | Mortar lines, surface variation |
| Building wall albedo  | Low 512 / Med 512 / High 1024 / Ultra 1024   | Procedural or CC0 texture                           | Per-building tint variation     |
| Roof albedo           | Low 256 / Med 512 / High 512 / Ultra 1024    | Procedural or CC0                                   | Tile or shingle pattern         |
| Tree bark             | Low 256 / Med 512 / High 512 / Ultra 1024    | CC0 (ambientCG bark or similar)                     | Tiling                          |
| Canopy leaves         | Low 256 / Med 512 / High 512 / Ultra 1024    | Procedural or CC0                                   | Alpha-tested leaf clusters      |
| Water                 | Low 256 / Med 512 / High 512 / Ultra 1024    | Procedural (upgraded)                               | Animated normal + albedo        |

**Texture compression:** Use KTX2/Basis Universal compression for all textures shipped in the build when the Vite build pipeline supports it. If KTX2 tooling adds complexity or cost, fall back to compressed PNG/WebP textures with mipmaps generated by Three.js. The Implementer should evaluate `vite-plugin-ktx2` or `three-stdlib` KTX2 loader; if neither is straightforward, standard PNG textures with mipmaps are acceptable.

#### 4.1.5 Environment map (HDR)

| Asset                  | Source                             | License | Resolution                        | Notes                                                 |
| ---------------------- | ---------------------------------- | ------- | --------------------------------- | ----------------------------------------------------- |
| Late-afternoon sky HDR | Poly Haven (https://polyhaven.com) | CC0     | 1K for Low/Med, 2K for High/Ultra | Provides ambient lighting, sky reflection, and skybox |

Poly Haven offers CC0 HDR environment maps. Select one that matches the "warm late-afternoon sun" art direction — look for "meadow", "field", or "park" HDRIs with warm golden-hour tones.

#### 4.1.6 Attribution

Create `THIRD_PARTY_NOTICES.md` at the repository root. List every third-party asset:

```markdown
# Third-Party Notices

This project uses the following third-party assets under their respective licenses.

## 3D Models

| Asset | Author | Source | License              |
| ----- | ------ | ------ | -------------------- |
| ...   | ...    | ...    | CC0 / CC-BY / Mixamo |

## Textures

| Texture | Author | Source | License |
| ------- | ------ | ------ | ------- |
| ...     | ...    | ...    | CC0     |

## Environment Maps

| HDRI | Author | Source     | License |
| ---- | ------ | ---------- | ------- |
| ...  | ...    | Poly Haven | CC0     |

## Fonts

Fredoka and Nunito are already bundled from `@fontsource-variable`. No change.

## Mixamo Animations

Animations from Mixamo (https://www.mixamo.com) are used under the Mixamo License,
which permits free use for personal and commercial purposes.
```

### 4.2 Scene composition

#### 4.2.1 What changes vs what stays procedural

| Component         | Current                                   | TASK-003 target                                                                                        | Rationale                                                            |
| ----------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `Lighting`        | ambient + hemisphere + 2 directional      | Enhanced: HDR environment + directional sun with improved shadows + fill light + optional point lights | HDR provides realistic ambient; directional sun casts better shadows |
| `Ground`          | Canvas-generated grass + pavement, no PBR | PBR ground with albedo + normal + roughness maps                                                       | Dramatically improves surface quality                                |
| `Fountain`        | Procedural stacked cylinders              | Replace with GLB fountain OR enhance with PBR materials + better water shader                          | Centerpiece deserves high detail                                     |
| `Cafe`            | Procedural box construction               | Replace with GLB OR enhance with PBR materials, awning textures, signage                               | Hero building; visible at all zoom levels                            |
| `Residence`       | Procedural multi-story                    | Replace with GLB OR enhance with PBR materials                                                         | Large building; benefits from texture detail                         |
| `House`           | Procedural with porch                     | Replace with GLB OR enhance with PBR materials                                                         | Smaller; may keep procedural with textures                           |
| `Playground`      | Procedural basic shapes                   | Replace with GLB playground equipment (CC0)                                                            | Small asset; easy to source                                          |
| `Nature`          | Procedural icosahedron trees              | Mix of GLB trees (hero cherry trees) + enhanced procedural                                             | Cherry trees are distinctive; GLB improves them                      |
| `StreetFurniture` | Procedural benches/lamps                  | Replace with GLB from Kenney kit                                                                       | Small, uniform assets; benefit from consistency                      |
| `DistantScene`    | Procedural faded shapes                   | Enhanced with LOD and better fog integration                                                           | Keeps the horizon feeling alive                                      |
| `AvatarModel`     | Procedural humanoid                       | Replace with Mixamo-rigged GLB humanoid                                                                | Core visual upgrade                                                  |
| `textures.ts`     | Canvas-generated 256/512                  | Keep for fallback; add PBR texture loader for asset-based materials                                    | Backward compatibility                                               |

**Decision rule:** When a suitable CC0 GLB asset exists within poly budget, use it. When it does not, enhance the existing procedural geometry with PBR materials. The Implementer evaluates asset availability during Phase 3.1 and makes per-asset decisions documented in the implementation report.

#### 4.2.2 Asset placement plan

All assets use the existing world coordinate system. Buildings, fountain, and playground keep their current positions. The `COLLIDERS` array in `world.ts` is not changed. If a replacement GLB has different proportions than the procedural original, scale and position it to fit within the same collider bounds.

| Zone                 | Current position                    | Assets placed                                             | Notes                                       |
| -------------------- | ----------------------------------- | --------------------------------------------------------- | ------------------------------------------- |
| Café                 | `[-9.4, 0, -7.05]`                  | Café GLB + terrace tables/chairs + awning + potted plants | Match collider `[-13.2, -5.6, -11.2, -3.1]` |
| Residence            | `[10.2, 0, -8.0]`                   | Apartment GLB + balconies + rooftop details               | Match collider `[7.0, 13.2, -12.2, -3.6]`   |
| House                | `[-10.2, 0, 8.1]`                   | House GLB + porch + fence + garden                        | Match collider `[-13.2, -7.2, 4.6, 10.8]`   |
| Fountain             | `[0, 0, 0]`                         | Fountain GLB or enhanced procedural                       | Keep water animation                        |
| Playground           | `[~10, 0, ~7.5]`                    | Swing, slide, sandbox GLBs                                | Match collider `[7.3, 12.9, 5.2, 9.8]`      |
| Cherry trees         | Scattered per `TREES` array         | 2–3 GLB cherry blossom trees at pink=true positions       | Hero vegetation                             |
| Shade trees          | Scattered per `TREES` array         | 5–6 GLB shade trees at green positions                    | Uniform canopy                              |
| Bushes               | Scattered per `BUSHES` array        | GLB or enhanced procedural bushes                         | Match current positions                     |
| Benches              | Current `StreetFurniture` positions | 4–6 GLB benches                                           | Along paths                                 |
| Lamps                | Current `StreetFurniture` positions | 6–8 GLB lamps with point lights (High/Ultra only)         | Warm point light per lamp                   |
| Flower beds          | New, near café and house            | Instanced flower planes with alpha                        | Adds color and density                      |
| Distant neighborhood | Current `DistantScene` positions    | LOD-enhanced simplified buildings                         | Fog hides detail                            |

#### 4.2.3 Terrain and ground

Replace the current flat ground planes with a layered PBR ground:

1. **Base grass plane (96×96):** High-res grass albedo (CC0 or upgraded procedural), normal map for blade detail, roughness map for wet/dry variation. Tiling repeat adjusted for resolution.
2. **Pavement circle (radius 13.4):** Stone/brick albedo with normal map showing mortar lines. The procedural canvas texture is replaced or overlaid.
3. **Pathways:** Add paved paths connecting the café, house, and playground to the central plaza — thin plane meshes with the pavement PBR material.
4. **Grass variation:** The instanced grass tufts (currently 90 cones) increase to 120–200 with a better material (alpha-tested grass blade texture or improved cone material with grass-color variation).

#### 4.2.4 Vegetation

- **Hero cherry blossom trees:** Replace procedural icosahedron canopies with GLB cherry trees at the 3 positions marked `pink: true`. GLB should have a detailed trunk, branching canopy with pink leaf material (alpha-tested or opaque, depending on asset). Target 1,000–2,000 tris per tree.
- **Shade trees:** Replace procedural trees at green positions with 1–2 GLB tree variants (rotated/scaled for variety). Target 500–1,200 tris per tree.
- **Bushes:** Replace with GLB bush clusters or enhance procedural with better leaf material.
- **Flower beds:** Add 2–3 flower bed areas near the café terrace and house porch. Use instanced mesh with a small flower plane (2 tris each, alpha-tested texture with 4–6 flower colors). 40–80 instances total.
- **Grass tufts:** Increase count from 90 to 120–200. Use a better material — alpha-tested grass blade texture or multi-blade cluster.

#### 4.2.5 Lighting

Replace `Lighting.tsx` with an enhanced lighting setup:

1. **HDR environment map:** Load the selected Poly Haven CC0 HDRI using `@react-three/drei`'s `Environment` component. Set `background={false}` (the sky color/fog handles the background). The environment provides ambient diffuse lighting and subtle reflections.
   - Low/Medium: 1K HDR, `environmentIntensity={0.5}`
   - High/Ultra: 2K HDR, `environmentIntensity={0.6}`

2. **Directional sun light:** Keep the existing warm sun direction `[14, 22, 10]` and color `#fff2d8`. Enhance:
   - Intensity: 2.0–2.5 depending on setting
   - Shadow map: per-setting resolution (see §4.4)
   - Shadow bias and normalBias: tune per setting to avoid acne
   - `shadow-camera` frustum: keep orthographic `[-24, 24, 24, -24, 1, 80]`
   - High/Ultra: enable `shadow-radius` for PCF soft shadows (if WebGL2 supports it)

3. **Hemisphere light:** Keep as fill. Adjust intensity based on HDRI presence (reduce when HDRI is active to avoid double-counting ambient).

4. **Fill light:** Keep the cool blue directional fill from `[-12, 10, -10]`. Reduce intensity when HDRI is active.

5. **Point lights (High/Ultra only):** Add warm point lights at lamp positions and inside the café windows. Each point light:
   - Color: `#ffd4a0` (warm)
   - Intensity: 0.5–1.5
   - Distance: 6–10 units
   - Decay: 2
   - Cast shadows: only on Ultra, max 2 shadow-casting point lights
   - Low/Medium: no point lights

6. **Ambient light:** Remove or reduce to near-zero when HDRI is active. The environment map replaces the flat ambient.

#### 4.2.6 Post-processing

Add an optional post-processing pipeline using `@react-three/postprocessing` (new dependency, requires approval — see §4.1). The pipeline is togglable by graphics setting:

| Effect              | Low          | Medium                                     | High                                           | Ultra                                        |
| ------------------- | ------------ | ------------------------------------------ | ---------------------------------------------- | -------------------------------------------- |
| Tone mapping (ACES) | ✓ (built-in) | ✓                                          | ✓                                              | ✓                                            |
| Bloom               | Off          | Subtle (threshold 0.9, intensity 0.15)     | Medium (threshold 0.85, intensity 0.2)         | Full (threshold 0.8, intensity 0.25)         |
| SSAO                | Off          | Low (radius 0.3, intensity 0.5, 8 samples) | Medium (radius 0.5, intensity 0.7, 16 samples) | High (radius 0.5, intensity 0.8, 32 samples) |
| Vignette            | Off          | Off                                        | Subtle (offset 0.3, darkness 0.4)              | Medium (offset 0.25, darkness 0.5)           |
| Color grading / LUT | Off          | Off                                        | Subtle warm shift                              | Warm shift + saturation boost                |

**Implementation:** Use `@react-three/postprocessing` `EffectComposer` with `Bloom`, `SSAO`, `Vignette`, and `ColorAverage` or `LUT` effects. Wrap in a `<GraphicsEffects>` component that reads the current setting and conditionally renders effects. The composer adds one additional render pass; benchmark to confirm the frame budget allows it.

**Fallback:** If `@react-three/postprocessing` causes compatibility issues or cannot be added, use Three.js's built-in tone mapping (`ACESFilmicToneMapping`) and skip bloom/SSAO/vignette. Document the decision.

### 4.3 Character system

#### 4.3.1 Replace AvatarModel

Replace the procedural `AvatarModel` in `apps/web/src/game/scene/Avatar.tsx` with a GLB-based rigged character.

**New component:** `apps/web/src/game/scene/CharacterModel.tsx`

```typescript
interface CharacterModelProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale?: number;
}
```

The component:

1. Loads the base humanoid GLB using `useGLTF` from `@react-three/drei` (with `Suspense`).
2. Applies `THREE.AnimationMixer` for animation playback.
3. Applies per-appearance customization: skin tone tint, hair color tint, clothing color tint via material color overrides or texture swaps.
4. Reads `MotionState.moving` and position delta to select the correct animation clip.

**Backward compatibility:** The old `AvatarModel` is kept as a fallback. If the GLB fails to load (network error, missing file), the procedural avatar renders instead. This ensures the scene never shows an empty spot.

**The `NameTag` and `SpeechBubble` components remain unchanged.** They use `@react-three/drei`'s `Html` and are independent of the character mesh.

#### 4.3.2 Animation state machine

Inside `CharacterModel`, a `useFrame` callback drives the animation mixer:

1. Compute `speed` from the position delta between the current and previous frame.
2. Determine target animation: `idle` if not moving, `walk` if speed < run threshold, `run` if speed >= run threshold.
3. Cross-fade to the target clip with a 0.2-second blend duration using `AnimationAction.crossFadeTo`.
4. Call `mixer.update(delta)` each frame.

The state machine reads from the existing `MotionState` ref — no new React state, no new store fields, no new network messages.

**For NPCs:** NPCs use the same `CharacterModel` but with a fixed idle animation. They do not move, so the mixer stays on idle.

**For remote avatars:** `RemoteAvatar` uses `CharacterModel` with the interpolated position delta driving the walk/idle animation, same as the local player.

#### 4.3.3 Customization (skin/hair/clothing)

The existing `AvatarAppearance` has six index fields: `skinTone`, `hairStyle`, `hairColor`, `topColor`, `bottomColor`, `shoeColor`.

**Phase 3.3 approach:** Map each palette index to a material color override on the GLB:

- Traverse the loaded GLB scene for named meshes (e.g., "Skin", "Hair", "Top", "Bottom", "Shoes").
- Clone the material and set its `color` to the palette value.
- This preserves the existing palette system without requiring separate texture sets per combination.

**Hair styles:** The GLB has one hair mesh. For TASK-003, `hairStyle` changes the hair mesh visibility or swaps between 2–3 hair GLB variants (if available). If only one hair mesh is available, `hairStyle` changes only the hair color, and the style index is preserved for future expansion. Document the limitation.

**Future expansion:** TASK-003 does not add new palette entries, new appearance fields, or new customization UI. The existing `AvatarPanel` continues to work with the same controls.

#### 4.3.4 LOD for characters

| Distance from camera | LOD level | Geometry                                                     | Animation                 |
| -------------------- | --------- | ------------------------------------------------------------ | ------------------------- |
| 0–15 units           | Full      | Full GLB (~7,500 tris)                                       | Full skeletal animation   |
| 15–30 units          | Medium    | Simplified GLB (~2,000 tris) or full with reduced bone count | Walk/idle only            |
| 30+ units            | Low       | Billboard or simplified capsule (~200 tris)                  | No animation; static pose |

Use `THREE.LOD` or drei's `Detailed` component. For the orthographic camera, "distance" is computed in world units from the camera target, not screen pixels.

**Character count cap:** See §4.4. When the number of rendered characters exceeds the cap for the current setting, distant characters switch to the lowest LOD or are hidden.

#### 4.3.5 Network sync

No protocol changes. The existing `PlayerState` already carries `position`, `rotation`, `moving`, and `appearance`. The client derives animation state from these fields:

- `moving === true` → walk/run animation (speed from position delta)
- `moving === false` → idle animation
- `appearance` → material color overrides

No new messages are sent. No server changes are required.

### 4.4 Performance architecture

#### 4.4.1 Graphics settings

Add a `GraphicsSetting` type and persistent setting:

```typescript
export type GraphicsSetting = 'low' | 'medium' | 'high' | 'ultra';
```

Add to `useGameStore`:

- Field: `graphics: GraphicsSetting` (default: `'medium'`)
- Action: `setGraphics(setting: GraphicsSetting): void`

Persist through the existing Zustand persist middleware (if present) or `localStorage`.

**Concrete per-setting values:**

| Parameter                     | Low           | Medium                  | High                   | Ultra                      |
| ----------------------------- | ------------- | ----------------------- | ---------------------- | -------------------------- |
| Shadow map resolution         | 512×512       | 1024×1024               | 2048×2048              | 4096×4096                  |
| Shadow type                   | Hard (no PCF) | PCF soft                | PCF soft               | PCSS (if supported)        |
| Texture resolution multiplier | 0.5 (256/512) | 1.0 (512/1024)          | 1.0 (1024)             | 1.0 (1024/2048)            |
| HDR environment               | Off           | 1K                      | 2K                     | 2K                         |
| SSAO                          | Off           | Low (8 samples)         | Medium (16 samples)    | High (32 samples)          |
| Bloom                         | Off           | Subtle                  | Medium                 | Full                       |
| Vignette                      | Off           | Off                     | Subtle                 | Medium                     |
| Point lights                  | Off (0)       | Off (0)                 | On (max 4, no shadows) | On (max 6, 2 with shadows) |
| Draw distance (fog far)       | 80            | 100                     | 115                    | 130                        |
| LOD switch distances          | 10 / 20       | 15 / 30                 | 20 / 40                | 25 / 50                    |
| Character LOD                 | Capsule only  | Medium at 20, low at 35 | Full at 20, med at 35  | Full at 25, med at 45      |
| Character count cap           | 5             | 10                      | 15                     | 20                         |
| DPR cap                       | 1.0           | 1.5                     | 1.75                   | 1.75                       |
| Anisotropy                    | 1             | 4                       | 8                      | 16                         |
| Post-processing               | Off           | Bloom only              | Bloom + SSAO           | Full pipeline              |
| Target FPS                    | 30            | 30                      | 60                     | 60                         |
| Frame budget                  | 33ms          | 33ms                    | 16ms                   | 16ms                       |

#### 4.4.2 Implementation of settings

Create `apps/web/src/game/settings/GraphicsConfig.ts`:

```typescript
export interface GraphicsConfig {
  shadowMapSize: number;
  shadowType: 'hard' | 'pcf' | 'pcss';
  textureScale: number;
  hdrEnabled: boolean;
  hdrResolution: '1k' | '2k';
  ssao: 'off' | 'low' | 'medium' | 'high';
  bloom: 'off' | 'subtle' | 'medium' | 'full';
  vignette: 'off' | 'subtle' | 'medium';
  pointLights: boolean;
  maxPointLights: number;
  shadowCastingPointLights: number;
  fogFar: number;
  lodDistances: [number, number];
  characterLodDistances: [number, number];
  characterCountCap: number;
  dprCap: number;
  anisotropy: number;
  postProcessing: boolean;
  targetFps: number;
}

export function getGraphicsConfig(setting: GraphicsSetting): GraphicsConfig;
```

The `GameCanvas` component reads `graphics` from the store and passes the config to child components. The `Lighting`, `Ground`, `Nature`, `CharacterModel`, and post-processing components read the config to adjust their behavior.

**Dynamic switching:** When the user changes the setting in the UI, the scene reconfigures without a full reload. This means:

- Shadow map size change triggers shadow map reallocation (Three.js handles this).
- Texture resolution change swaps materials (requires material rebuild — do this lazily, not on every frame).
- Post-processing effects are added/removed from the effect composer.
- Point lights are added/removed from the scene.
- Fog distance is updated.
- DPR change triggers a canvas resize.

**Default setting:** Detect the user's GPU capability on first load:

- If `navigator.hardwareConcurrency <= 4` or the GPU is in a known low-end list → default to `'low'`.
- Otherwise → default to `'medium'`.
- The user can override in the Settings panel.

#### 4.4.3 Instancing strategy

| Asset         | Current instancing   | TASK-003 instancing                                    |
| ------------- | -------------------- | ------------------------------------------------------ |
| Grass tufts   | 90 instances (cones) | 120–200 instances (improved material)                  |
| Flower planes | 0                    | 40–80 instances (alpha-tested)                         |
| Trees         | 9 individual meshes  | Keep individual (hero assets, need per-tree animation) |
| Bushes        | 7 individual meshes  | Keep individual                                        |
| Benches/lamps | Individual meshes    | Instance if >3 of same model                           |
| Characters    | Individual meshes    | LOD-based; distant chars use simpler geometry          |

**InstancedMesh usage:** For grass and flowers, use `THREE.InstancedMesh` (already used for grass tufts). For trees and bushes, individual meshes allow per-instance wind animation in `useFrame`.

**Memory budget targets:**

| Setting | Texture VRAM budget | Mesh VRAM budget | Total GPU target |
| ------- | ------------------- | ---------------- | ---------------- |
| Low     | 64 MB               | 32 MB            | 128 MB           |
| Medium  | 128 MB              | 64 MB            | 256 MB           |
| High    | 256 MB              | 128 MB           | 512 MB           |
| Ultra   | 512 MB              | 256 MB           | 1024 MB          |

These are guidelines, not hard limits. The Implementer measures actual usage with browser dev tools and adjusts.

#### 4.4.4 Frustum culling and occlusion

Three.js performs frustum culling by default. Ensure:

- All meshes have correct bounding spheres (`geometry.computeBoundingSphere()` is called by default for built-in geometries; verify for loaded GLBs).
- `DistantScene` uses LOD or is culled beyond the fog line.
- No mesh renders outside the fog far plane.

**Occlusion culling** is not implemented in TASK-003. Three.js does not have built-in occlusion culling, and the isometric view means most of the scene is visible anyway. The fog and LOD handle distant geometry sufficiently.

#### 4.4.5 Texture atlasing

If multiple building props share materials, combine their textures into a single atlas to reduce draw calls. This is an optimization to evaluate during Phase 3.5 if draw calls are too high. Not required for Phases 3.1–3.4.

#### 4.4.6 Frame time budgets

| Setting | Target FPS | Frame budget | Render pass budget | Post-processing budget |
| ------- | ---------- | ------------ | ------------------ | ---------------------- |
| Low     | 30         | 33ms         | 28ms               | 0ms (off)              |
| Medium  | 30         | 33ms         | 26ms               | 5ms                    |
| High    | 60         | 16ms         | 12ms               | 3ms                    |
| Ultra   | 60         | 16ms         | 10ms               | 4ms                    |

The remaining budget is for React reconciliation, event handling, and browser compositing.

### 4.5 Graphics settings UI

Add a graphics settings block to the existing `SettingsPanel`:

| i18n key                        | Spanish                                         | English                                 |
| ------------------------------- | ----------------------------------------------- | --------------------------------------- |
| `settings.graphics`             | `Gráficos`                                      | `Graphics`                              |
| `settings.graphics.low`         | `Bajo`                                          | `Low`                                   |
| `settings.graphics.medium`      | `Medio`                                         | `Medium`                                |
| `settings.graphics.high`        | `Alto`                                          | `High`                                  |
| `settings.graphics.ultra`       | `Ultra`                                         | `Ultra`                                 |
| `settings.graphics.description` | `Ajusta la calidad visual según tu dispositivo` | `Adjust visual quality for your device` |

The UI is four radio-style buttons (like the language selector) with `aria-pressed`. Selecting a setting calls `setGraphics(setting)`. The change takes effect immediately.

### 4.6 Implementation phases

#### Phase 3.1 — Asset pipeline setup

**Deliverables:**

1. Asset directory structure: `apps/web/public/assets/models/`, `apps/web/public/assets/textures/`, `apps/web/public/assets/hdri/`.
2. GLB loader utility: wraps `useGLTF` from drei with error handling, fallback, and loading state.
3. Texture loader utility: loads albedo/normal/roughness/AO maps with setting-based resolution selection.
4. `THIRD_PARTY_NOTICES.md` with initial asset list.
5. Verify all downloaded assets have valid CC0/CC-BY/Mixamo licenses.

**Acceptance criteria:**

- GLB loader successfully loads a test model and renders it in the scene.
- Texture loader loads a PBR material set and applies it to a test mesh.
- `THIRD_PARTY_NOTICES.md` exists with correct attribution for every downloaded asset.
- No paid or card-required asset is included.

#### Phase 3.2 — Scene rebuild

**Deliverables:**

1. Replace/enhance `Ground.tsx` with PBR materials.
2. Replace/enhance `Fountain.tsx` with GLB or enhanced PBR.
3. Replace/enhance `Cafe.tsx`, `Residence.tsx`, `House.tsx` with GLB or enhanced PBR.
4. Replace `Playground.tsx` with GLB equipment.
5. Replace `StreetFurniture.tsx` with GLB benches/lamps.
6. Enhance `Nature.tsx` with GLB trees (at least cherry blossoms) and improved materials.
7. Add flower beds (instanced).
8. Upgrade `Lighting.tsx` with HDR environment map and enhanced sun.
9. Ensure all assets fit within existing collider bounds.

**Acceptance criteria:**

- The scene renders with PBR materials on all major surfaces.
- The HDR environment map loads and provides ambient lighting.
- All building colliders still match `world.ts`.
- The scene visually matches the art direction's warm, stylized-realism mood.
- FPS remains ≥30 on a mid-range integrated GPU at Medium settings.

#### Phase 3.3 — Character system

**Deliverables:**

1. `CharacterModel.tsx` replacing `AvatarModel` with GLB-based rigged character.
2. Mixamo animation import: idle, walk, run clips loaded and playable.
3. Animation state machine: idle/walk/run based on `MotionState` and position delta.
4. Appearance customization: skin/hair/clothing color overrides from existing palette.
5. Character LOD: full/medium/low based on distance.
6. Fallback: procedural `AvatarModel` if GLB fails to load.
7. NPC and remote avatar integration.

**Acceptance criteria:**

- The player avatar renders as a rigged humanoid with visible animation.
- Walking triggers the walk animation; standing still triggers idle.
- Skin/hair/clothing colors change when the user adjusts the avatar panel.
- NPCs render with the new character model.
- Remote avatars render and animate correctly.
- If the GLB fails to load, the procedural avatar appears as fallback.
- Character count does not exceed the setting's cap.

#### Phase 3.4 — Post-processing and graphics settings UI

**Deliverables:**

1. Add `@react-three/postprocessing` dependency (or document fallback).
2. `<GraphicsEffects>` component with bloom, SSAO, vignette, tone mapping.
3. `GraphicsConfig.ts` with per-setting configuration.
4. Graphics settings UI in `SettingsPanel`.
5. Dynamic switching: changing setting reconfigures the scene without reload.
6. Persist the selected setting.

**Acceptance criteria:**

- Each graphics setting produces visually distinct output.
- Low disables all post-processing and point lights.
- Ultra enables full pipeline with bloom, SSAO, vignette, and point lights.
- Switching settings does not reload the page or disconnect from the room.
- The setting persists across page reloads.
- All new UI copy uses i18n keys in both `es` and `en`.

#### Phase 3.5 — Performance optimization

**Deliverables:**

1. Profile each graphics setting on integrated and discrete GPUs.
2. Implement character LOD switching.
3. Implement vegetation instancing improvements.
4. Optimize texture memory (dispose unused resolution variants).
5. Verify frame time budgets per setting.
6. Add a simple FPS counter (dev-only, hidden behind a debug flag).

**Acceptance criteria:**

- Low setting: ≥30fps on Intel UHD 620 or equivalent.
- Medium setting: ≥30fps on Intel Iris Xe or equivalent.
- High setting: ≥60fps on discrete GPU (GTX 1650 or equivalent).
- Ultra setting: ≥60fps on mid-range discrete GPU (RTX 3060 or equivalent).
- No frame spikes >2× the budget during normal gameplay (walking, chatting, camera zoom).
- Total texture VRAM within budget per setting.

## 5. Non-functional requirements

- **Performance:** Maintain ≥30fps at Medium settings on integrated GPUs (Intel UHD 620 / Iris Xe). Maintain ≥60fps at High settings on discrete GPUs. No per-frame React state. Keep the existing 10Hz movement cadence and 750ms chat cooldown.
- **Memory:** Total GPU memory (textures + meshes) within setting-specific budgets. No memory leaks — dispose GLB scenes, animation mixers, and textures on unmount.
- **Bundle size:** GLB assets are served from `/assets/` (public directory), not bundled into the JS. The JS bundle should not grow by more than 50KB (for the post-processing library and new components). Total asset download size (all models + textures + HDRI at Ultra) should be under 30MB; lazy-load per asset.
- **Loading:** Show a loading indicator (existing `Suspense` fallback is `null`; consider a brief loading overlay for the first GLB load). Assets load lazily — the scene renders with procedural fallbacks while GLBs download.
- **Accessibility:** The graphics settings UI meets WCAG 2.2 AA: radio buttons with `aria-pressed`, visible focus, 44px touch targets, and i18n labels. Post-processing effects respect `prefers-reduced-motion` — disable bloom/SSAO/vignette animation when the preference is set.
- **Compatibility:** WebGL2 required (already the case). HDR texture support required for environment maps; fall back to no HDRI on devices that lack it. `@react-three/postprocessing` requires WebGL2; if unavailable, skip post-processing gracefully.
- **i18n:** All new user-facing strings (graphics settings labels, loading text, attribution notices) use i18n keys. Spanish default, English complete.
- **Code quality:** Strict TypeScript. No `any`. Existing ESLint/Prettier rules. No unused code. New files follow the existing module structure.
- **Documentation:** Update `README.md` with the graphics settings description. Update `THIRD_PARTY_NOTICES.md` with final asset list. Update `docs/tasks/TASK-003.md` with implementation results.

## 6. Out of scope

- New game logic, interactions, or mechanics.
- Changes to server authority, room protocol, or wire messages.
- New HUD panels or changes to existing panel behavior (except adding the graphics block to Settings).
- New avatar customization fields (body type, face features, accessories).
- Interior scenes, furniture placement, or home visits.
- Audio or sound effects.
- Mobile touch controls or click-to-move.
- Production deployment, CDN configuration, or asset hosting changes.
- Paid asset purchases or commissioned art.
- New dependencies beyond `@react-three/postprocessing` (or its documented fallback).
- Changes to `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, or `docs/reference/plaza-style.webp`.
- Chat moderation, persistence, or economy features.
- Weather systems, day/night cycle, or seasonal changes.

## 7. Affected modules and files

### New files

| File                                                   | Purpose                                          |
| ------------------------------------------------------ | ------------------------------------------------ |
| `apps/web/src/game/scene/CharacterModel.tsx`           | GLB-based rigged character with animation        |
| `apps/web/src/game/settings/GraphicsConfig.ts`         | Per-setting configuration values                 |
| `apps/web/src/game/settings/GraphicsEffects.tsx`       | Post-processing effect composer                  |
| `apps/web/src/game/loaders/useCharacterGLB.ts`         | GLB loader with fallback and caching             |
| `apps/web/src/game/loaders/usePBRTexture.ts`           | PBR texture loader with setting-based resolution |
| `apps/web/public/assets/models/**/*.glb`               | Character, building, prop, and vegetation GLBs   |
| `apps/web/public/assets/textures/**/*.png\|webp\|ktx2` | PBR texture maps                                 |
| `apps/web/public/assets/hdri/**/*.hdr`                 | HDR environment maps                             |
| `THIRD_PARTY_NOTICES.md`                               | Asset attribution at repo root                   |

### Modified files

| File                                          | Change                                                                  |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| `apps/web/src/game/GameCanvas.tsx`            | Add post-processing composer, HDR environment, graphics config provider |
| `apps/web/src/game/scene/PlazaScene.tsx`      | Swap `AvatarModel` for `CharacterModel`, integrate new lighting         |
| `apps/web/src/game/scene/Lighting.tsx`        | HDRI environment, enhanced sun, point lights                            |
| `apps/web/src/game/scene/Ground.tsx`          | PBR materials, tiling textures                                          |
| `apps/web/src/game/scene/Fountain.tsx`        | GLB replacement or PBR upgrade                                          |
| `apps/web/src/game/scene/Cafe.tsx`            | GLB replacement or PBR upgrade                                          |
| `apps/web/src/game/scene/Residence.tsx`       | GLB replacement or PBR upgrade                                          |
| `apps/web/src/game/scene/House.tsx`           | GLB replacement or PBR upgrade                                          |
| `apps/web/src/game/scene/Playground.tsx`      | GLB replacement                                                         |
| `apps/web/src/game/scene/Nature.tsx`          | GLB trees, enhanced materials, flower beds                              |
| `apps/web/src/game/scene/StreetFurniture.tsx` | GLB benches/lamps                                                       |
| `apps/web/src/game/scene/DistantScene.tsx`    | LOD improvements                                                        |
| `apps/web/src/game/scene/Avatar.tsx`          | Keep as fallback; mark deprecated                                       |
| `apps/web/src/game/scene/Characters.tsx`      | Use `CharacterModel` instead of `AvatarModel` for NPCs and avatars      |
| `apps/web/src/game/textures.ts`               | Keep for fallback; add PBR variants                                     |
| `apps/web/src/state/useGameStore.ts`          | Add `graphics` field and `setGraphics` action                           |
| `apps/web/src/ui/panels/SettingsPanel.tsx`    | Add graphics settings block                                             |
| `packages/game-config/src/i18n.ts`            | Add graphics settings i18n keys                                         |
| `apps/web/package.json`                       | Add `@react-three/postprocessing` (or document fallback)                |

### Explicitly untouched

| File                                        | Reason                                              |
| ------------------------------------------- | --------------------------------------------------- |
| `apps/game-server/src/**`                   | No server changes                                   |
| `apps/api/src/**`                           | No API changes                                      |
| `packages/game-types/src/**`                | No protocol changes                                 |
| `packages/validation/src/**`                | No validation changes                               |
| `packages/game-config/src/world.ts`         | Colliders and bounds unchanged                      |
| `packages/game-config/src/gameplay.ts`      | Movement rules unchanged                            |
| `packages/game-config/src/palette.ts`       | Palette unchanged                                   |
| `apps/web/src/net/**`                       | No networking changes                               |
| `apps/web/src/state/useRoomStore.ts`        | Room store unchanged                                |
| `apps/web/src/ui/**` (except SettingsPanel) | HUD unchanged                                       |
| `apps/web/src/styles/**`                    | CSS unchanged (unless graphics block needs styling) |
| `supabase/**`                               | No database changes                                 |
| `compose.yaml`, `Containerfile`             | No container changes                                |

## 8. Data and API contracts

### 8.1 Game store additions

```typescript
// Added to useGameStore
graphics: GraphicsSetting; // default: 'medium'
setGraphics: (setting: GraphicsSetting) => void;
```

No existing fields are changed. The `graphics` field is persisted alongside `locale`, `playerName`, `appearance`, etc.

### 8.2 GraphicsConfig contract

```typescript
export type GraphicsSetting = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsConfig {
  shadowMapSize: number; // 512 | 1024 | 2048 | 4096
  shadowType: 'hard' | 'pcf' | 'pcss';
  textureScale: number; // 0.5 | 1.0
  hdrEnabled: boolean;
  hdrResolution: '1k' | '2k';
  ssao: 'off' | 'low' | 'medium' | 'high';
  bloom: 'off' | 'subtle' | 'medium' | 'full';
  vignette: 'off' | 'subtle' | 'medium';
  pointLights: boolean;
  maxPointLights: number; // 0 | 0 | 4 | 6
  shadowCastingPointLights: number; // 0 | 0 | 0 | 2
  fogFar: number; // 80 | 100 | 115 | 130
  lodDistances: [number, number]; // near/far for environment LOD
  characterLodDistances: [number, number];
  characterCountCap: number; // 5 | 10 | 15 | 20
  dprCap: number; // 1.0 | 1.5 | 1.75
  anisotropy: number; // 1 | 4 | 8 | 16
  postProcessing: boolean;
  targetFps: number; // 30 | 30 | 60 | 60
}

export function getGraphicsConfig(setting: GraphicsSetting): GraphicsConfig;
```

### 8.3 CharacterModel contract

```typescript
export interface CharacterModelProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale?: number;
}

export function CharacterModel(props: CharacterModelProps): React.ReactNode;
```

Same interface as the existing `AvatarModel`. Drop-in replacement.

### 8.4 Room protocol

**No changes.** `PROTOCOL_VERSION` stays at 1. `ClientMessage` and `ServerMessage` types are unchanged. Animation state is derived client-side.

### 8.5 HTTP API

**No changes.**

### 8.6 i18n additions

New keys added to `packages/game-config/src/i18n.ts`:

| Key                             | Spanish                                         | English                                 |
| ------------------------------- | ----------------------------------------------- | --------------------------------------- |
| `settings.graphics`             | `Gráficos`                                      | `Graphics`                              |
| `settings.graphics.low`         | `Bajo`                                          | `Low`                                   |
| `settings.graphics.medium`      | `Medio`                                         | `Medium`                                |
| `settings.graphics.high`        | `Alto`                                          | `High`                                  |
| `settings.graphics.ultra`       | `Ultra`                                         | `Ultra`                                 |
| `settings.graphics.description` | `Ajusta la calidad visual según tu dispositivo` | `Adjust visual quality for your device` |
| `settings.graphics.applied`     | `Configuración aplicada`                        | `Settings applied`                      |

No other i18n keys are added. Scene copy, panel copy, and chat copy are unchanged.

### 8.7 Asset manifest

The Implementer creates a manifest of all loaded assets for debugging and attribution:

```typescript
// apps/web/src/game/loaders/assetManifest.ts
export const ASSET_MANIFEST = {
  characters: {
    base: '/assets/models/characters/humanoid.glb',
    animations: {
      idle: '/assets/models/animations/idle.glb',
      walk: '/assets/models/animations/walk.glb',
      run: '/assets/models/animations/run.glb',
      sit: '/assets/models/animations/sit.glb',
      wave: '/assets/models/animations/wave.glb',
    },
  },
  buildings: {
    cafe: '/assets/models/buildings/cafe.glb',
    residence: '/assets/models/buildings/residence.glb',
    house: '/assets/models/buildings/house.glb',
  },
  props: {
    fountain: '/assets/models/props/fountain.glb',
    bench: '/assets/models/props/bench.glb',
    lamp: '/assets/models/props/lamp.glb',
    playgroundSwing: '/assets/models/props/swing.glb',
    playgroundSlide: '/assets/models/props/slide.glb',
  },
  nature: {
    cherryTree: '/assets/models/nature/cherry-tree.glb',
    shadeTree: '/assets/models/nature/shade-tree.glb',
    bush: '/assets/models/nature/bush.glb',
  },
  textures: {
    grass: {
      albedo: '/assets/textures/grass/albedo.png',
      normal: '/assets/textures/grass/normal.png',
      roughness: '/assets/textures/grass/roughness.png',
    },
    pavement: {
      albedo: '/assets/textures/pavement/albedo.png',
      normal: '/assets/textures/pavement/normal.png',
    },
    // ... per asset
  },
  hdri: {
    '1k': '/assets/hdri/environment-1k.hdr',
    '2k': '/assets/hdri/environment-2k.hdr',
  },
} as const;
```

Paths are examples. The Implementer finalizes them based on actual downloaded assets.

## 9. Security considerations

- **Asset loading is client-side only.** GLB files, textures, and HDRIs are static files served from the Vite public directory. No server-side asset processing. No asset upload.
- **No new attack surface.** The graphics settings are client-side only. They do not affect the server, the WebSocket protocol, or database operations.
- **Third-party asset trust.** Downloaded GLB and texture files are from known CC0/CC-BY sources. Inspect files before committing: verify they are valid GLB/PNG and do not contain embedded scripts or unexpected data. GLB files can contain embedded JavaScript in extensions — strip unknown extensions during the import pipeline.
- **No secrets in assets.** Asset files do not contain credentials, API keys, or personal data.
- **No user-generated content.** TASK-003 does not add asset upload, custom texture loading from URLs, or user-provided GLB files. All assets are shipped with the build.
- **CDN/origin.** Assets are served from the same origin as the web app. No cross-origin asset loading. No CORS concerns for same-origin static files.
- **License compliance.** Every third-party asset is attributed in `THIRD_PARTY_NOTICES.md`. Failure to attribute CC-BY assets is a legal risk, not a security risk, but the Implementer must verify attribution before completing each phase.

## 10. Free-tier and deployment impact

| Area                             | TASK-003 use                                       | Free-tier impact                                                                                      | Guardrail                                                                                                |
| -------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Cloudflare Pages (static assets) | GLB models, textures, HDRIs served as static files | Increases total static asset size by ~20–30MB; Pages free tier is 500MB total and unlimited bandwidth | Monitor total asset size; compress GLB with gltf-transform or similar; use lazy loading                  |
| Cloudflare Workers               | No change                                          | None                                                                                                  | No change                                                                                                |
| Durable Objects                  | No change                                          | None                                                                                                  | No change                                                                                                |
| Supabase                         | No change                                          | None                                                                                                  | No change                                                                                                |
| GitHub repository                | GLB and texture files increase repo size           | GitHub free repos have a 1GB soft limit and 5GB/month bandwidth                                       | Use Git LFS if repo exceeds 1GB; or keep assets in a separate branch/directory and document the tradeoff |
| Local development                | Assets are served from the Vite dev server         | No additional infrastructure                                                                          | No change                                                                                                |
| CDN / R2                         | Not used in TASK-003                               | None                                                                                                  | Do not add R2 or external CDN                                                                            |

**Deployment note:** The increased asset size means the first page load downloads more data. Mitigate with:

1. Lazy loading: load GLB assets only when they enter the camera frustum or are about to be needed.
2. Compression: serve GLB files with gzip/brotli compression (Vite/Cloudflare handles this).
3. Progressive loading: show the procedural scene first, swap in GLB assets as they load.
4. Consider a loading screen with a progress bar for the initial asset download.

**Zero-cost verification:** All assets are CC0/CC-BY/Mixamo-free. No paid service is introduced. No card is required. Cloudflare Pages free tier accommodates the asset size increase.

## 11. Acceptance criteria (testable)

### Phase 3.1 — Asset pipeline

- [ ] **AC-01 — Asset directory structure.** `apps/web/public/assets/models/`, `apps/web/public/assets/textures/`, and `apps/web/public/assets/hdri/` exist with the expected subdirectories.
- [ ] **AC-02 — GLB loader.** The GLB loader utility loads a test GLB, renders it in a test scene, and handles load failure gracefully (fallback or error state).
- [ ] **AC-03 — Texture loader.** The PBR texture loader loads albedo + normal + roughness maps and applies them to a test mesh with correct tiling and color space.
- [ ] **AC-04 — Attribution file.** `THIRD_PARTY_NOTICES.md` exists at the repository root and lists every downloaded asset with name, source URL, license, and copyright holder.
- [ ] **AC-05 — License verification.** Every asset in the manifest is CC0, CC-BY (attributed), or Mixamo-free. No paid or card-required asset is present.

### Phase 3.2 — Scene rebuild

- [ ] **AC-06 — PBR ground.** The ground plane uses PBR materials with albedo + normal + roughness maps. The texture resolution matches the current graphics setting.
- [ ] **AC-07 — HDR environment.** The scene loads an HDR environment map that provides ambient lighting. The HDRI resolution matches the setting (1K for Low/Med, 2K for High/Ultra).
- [ ] **AC-08 — Enhanced lighting.** The directional sun casts shadows at the setting-specific resolution. Point lights appear at lamp positions on High/Ultra. The overall lighting mood matches "warm late-afternoon sun."
- [ ] **AC-09 — Building quality.** At least two of the three major buildings (Café, Residence, House) use GLB assets or PBR-enhanced procedural geometry with visible texture detail.
- [ ] **AC-10 — Vegetation quality.** Cherry blossom trees use GLB assets or significantly enhanced procedural geometry. Flower beds are present as instanced meshes. Grass tufts are increased to ≥120 instances.
- [ ] **AC-11 — Collider integrity.** `WORLD_BOUNDS`, `COLLIDERS`, `FOUNTAIN`, and `PLAYER_RADIUS` are unchanged. All replacement assets fit within their collider bounds. `npx pnpm --filter @the-simsis/game-config exec vitest run src/world.test.ts` passes.
- [ ] **AC-12 — Visual mood check.** At Medium settings, the scene visually matches the art direction: warm late-afternoon light, soft shadows, dense but tidy environment, readable at the default orthographic zoom.

### Phase 3.3 — Character system

- [ ] **AC-13 — GLB character renders.** The player avatar renders as a rigged GLB humanoid, not the procedural capsule/sphere construction.
- [ ] **AC-14 — Animation state machine.** Standing still plays the idle animation. Walking plays the walk animation. The transition cross-fades smoothly (≤0.3s blend).
- [ ] **AC-15 — Appearance customization.** Changing skin tone, hair color, top color, bottom color, or shoe color in the Avatar panel updates the GLB character's materials in real time.
- [ ] **AC-16 — NPC integration.** All five NPCs render with the new `CharacterModel` and play idle animations.
- [ ] **AC-17 — Remote avatar integration.** Remote avatars from other WebSocket clients render with `CharacterModel` and animate correctly (walk when moving, idle when stationary).
- [ ] **AC-18 — Fallback.** If the GLB fails to load (simulated by deleting the file or blocking the request), the procedural `AvatarModel` renders in its place. The scene never shows a missing-character gap.
- [ ] **AC-19 — Character LOD.** Characters beyond the setting's LOD distance render with simplified geometry or are hidden. The character count does not exceed the setting's cap.

### Phase 3.4 — Post-processing and settings

- [ ] **AC-20 — Graphics settings UI.** The Settings panel contains a "Graphics" block with four options (Low/Medium/High/Ultra). Each option is a radio button with `aria-pressed`, visible selection, and i18n labels.
- [ ] **AC-21 — Setting persistence.** The selected graphics setting persists across page reloads.
- [ ] **AC-22 — Dynamic switching.** Changing the setting takes effect within 2 seconds without a page reload, room disconnect, or visible glitch. Shadow map, textures, fog, point lights, and post-processing update.
- [ ] **AC-23 — Post-processing pipeline.** On High and Ultra, the scene has visible bloom, SSAO (contact shadows in corners/crevices), and subtle vignette. On Low, none of these effects are present.
- [ ] **AC-24 — i18n completeness.** All graphics settings keys resolve in both `es` and `en`. No hardcoded English or Spanish strings in JSX.
- [ ] **AC-25 — Reduced motion.** When `prefers-reduced-motion` is active, post-processing animation (bloom pulse, vignette) is disabled or set to static values.

### Phase 3.5 — Performance optimization

- [ ] **AC-26 — Low setting performance.** At Low settings on Intel UHD 620 or equivalent, the scene maintains ≥30fps with 5 characters visible.
- [ ] **AC-27 — Medium setting performance.** At Medium settings on Intel Iris Xe or equivalent, the scene maintains ≥30fps with 10 characters visible.
- [ ] **AC-28 — High setting performance.** At High settings on a discrete GPU (GTX 1650 or equivalent), the scene maintains ≥60fps with 15 characters visible.
- [ ] **AC-29 — Ultra setting performance.** At Ultra settings on a mid-range discrete GPU (RTX 3060 or equivalent), the scene maintains ≥60fps with 20 characters visible.
- [ ] **AC-30 — No frame spikes.** During 30 seconds of normal gameplay (walking, chatting, zooming), no frame exceeds 2× the setting's budget.
- [ ] **AC-31 — Memory budget.** Total texture VRAM at Ultra is ≤512MB. Total mesh VRAM at Ultra is ≤256MB. Measured with browser dev tools.
- [ ] **AC-32 — No memory leaks.** After 5 minutes of setting switches and scene navigation, GPU memory does not grow by more than 10%.

### Cross-phase

- [ ] **AC-33 — Quality gates.** `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`, `npx pnpm test`, and `npx pnpm build` all exit 0.
- [ ] **AC-34 — Container stack.** `podman compose up --build -d` succeeds. The web root loads the upgraded scene. API and game-server health endpoints respond. Room join works.
- [ ] **AC-35 — No protocol changes.** The WebSocket protocol version is still 1. No new message types are sent or received. `packages/game-types` is unchanged.
- [ ] **AC-36 — No server changes.** `apps/game-server/src/**` is untouched. `apps/api/src/**` is untouched.
- [ ] **AC-37 — Store contract.** The existing `useGameStore` fields and actions are unchanged. Only `graphics` and `setGraphics` are added.
- [ ] **AC-38 — World integrity.** `packages/game-config/src/world.ts`, `gameplay.ts`, and `palette.ts` are unchanged. All world tests pass.
- [ ] **AC-39 — i18n purity.** No new hardcoded user-facing prose in JSX/TSX. All new copy uses `MessageKey`-checked i18n keys. Both `es` and `en` are complete.
- [ ] **AC-40 — Attribution audit.** `THIRD_PARTY_NOTICES.md` lists every third-party asset. A manual spot-check of 5 random assets confirms the listed license matches the source.

## 12. Test scenarios

1. **Asset pipeline smoke test.** Run the GLB loader on a known-good model. Verify it renders. Delete the file and verify the fallback triggers. Check `THIRD_PARTY_NOTICES.md` exists.
2. **Scene visual check (Medium).** Open the scene at 1440×900 with Medium settings. Verify: PBR ground with visible texture detail, HDR ambient lighting, warm directional shadows, cherry blossom trees with GLB or enhanced procedural geometry, at least one building with GLB or PBR materials, flower beds present, grass tufts ≥120.
3. **Character animation check.** Stand still — verify idle animation plays (breathing, subtle movement). Walk with WASD — verify walk animation plays with smooth cross-fade. Stop — verify return to idle. Check that NPCs are in idle state.
4. **Appearance customization check.** Open Avatar panel. Change skin tone → verify 3D character skin color updates. Change hair color → verify hair color updates. Change top color → verify shirt color updates. Save → reload page → verify appearance persists.
5. **Graphics settings check.** Open Settings panel. Select Low → verify shadows are coarse, no post-processing, no point lights, fog is close. Select Ultra → verify fine shadows, bloom, SSAO, vignette, point lights at lamps. Switch back and forth → verify no page reload, no room disconnect.
6. **Performance benchmark (Low).** Set graphics to Low. Walk around the plaza for 30 seconds. Record average FPS. Expected: ≥30fps on Intel UHD 620.
7. **Performance benchmark (Medium).** Set graphics to Medium. Walk around for 30 seconds with 3 remote avatars. Record average FPS. Expected: ≥30fps on Intel Iris Xe.
8. **Performance benchmark (High/Ultra).** Set graphics to High. Walk around for 30 seconds. Record average FPS. Expected: ≥60fps on GTX 1650.
9. **Fallback check.** Delete `humanoid.glb` from the public directory. Reload the page. Verify the procedural `AvatarModel` renders in its place. No console errors (beyond the expected 404).
10. **Memory leak check.** Set graphics to Ultra. Switch between all four settings 10 times. Open Chrome DevTools → Memory tab. Take a heap snapshot. Compare with the initial snapshot. GPU memory growth should be <10%.
11. **Container stack check.** Run `podman compose up --build -d`. Open `http://localhost:5173/`. Verify the upgraded scene renders. Verify API health, game-server health, and room join still work.
12. **License audit.** Open `THIRD_PARTY_NOTICES.md`. Pick 5 random assets. Visit their source URLs. Verify the listed license matches the source page. Verify the copyright holder is correct.

## 13. Open questions and assumptions

### Assumptions

1. **Mixamo availability.** Mixamo (https://www.mixamo.com) is currently free with an Adobe account (no payment card). If Adobe changes this policy, the character system falls back to a CC0 humanoid from Sketchfab or a self-modeled mesh.
2. **Poly Haven availability.** Poly Haven (https://polyhaven.com) offers CC0 HDRIs. If the site changes its license or goes offline, the lighting falls back to the current procedural setup (no HDRI).
3. **Kenney asset availability.** Kenney's assets (https://kenney.nl) are CC0. If a specific kit is removed, substitute with another CC0 source or keep procedural geometry.
4. **`@react-three/postprocessing` compatibility.** The library is well-maintained and compatible with React Three Fiber. If it causes issues, the fallback is Three.js built-in tone mapping only (no bloom/SSAO/vignette).
5. **GLB pipeline.** The Vite dev server serves static files from `public/`. GLB files are loaded at runtime with `useGLTF`. No build-time GLB processing is required. If KTX2 texture compression is needed, it can be added as a build step later.
6. **GPU detection.** Initial graphics setting auto-detection uses `navigator.hardwareConcurrency` and a basic GPU heuristic. This is a rough approximation; the user can override manually.
7. **Asset size.** Total asset download at Ultra is estimated at ~25MB (compressed). This is within Cloudflare Pages' free-tier bandwidth (unlimited) and acceptable for a broadband connection. Mobile users on slow connections may experience longer load times; the progressive loading strategy mitigates this.

### Open questions

1. **Q1: Mixamo vs CC0 humanoid.** Mixamo's license permits free commercial use but requires an Adobe account. Is this acceptable, or must we use a purely CC0 humanoid with no account requirement? **Recommendation:** Use Mixamo for development; ship with a CC0 alternative if licensing review raises concerns. The Implementer downloads both and evaluates during Phase 3.1.
2. **Q2: `@react-three/postprocessing` dependency.** This is a new dependency not in the current `package.json`. It is well-maintained (~3M weekly npm downloads) and free (MIT license). **Recommendation:** Approve the dependency. If the Implementer finds compatibility issues, fall back to Three.js built-in tone mapping only.
3. **Q3: Git LFS for large assets.** GLB and texture files may push the repository size toward GitHub's 1GB soft limit. **Recommendation:** Monitor repo size. If it exceeds 500MB, consider Git LFS or a separate asset repository. For TASK-003, keep assets in the main repo and document the size.
4. **Q4: KTX2 texture compression.** KTX2/Basis Universal reduces texture VRAM significantly but adds build complexity. **Recommendation:** Defer KTX2 to a future task. Use standard PNG/WebP textures with mipmaps for TASK-003. Revisit if texture VRAM exceeds budgets.
5. **Q5: Run animation trigger.** The current protocol does not distinguish walk from run (only `moving: boolean`). Run animation would require speed-based detection from position delta. **Recommendation:** Implement speed-based walk/run detection client-side. If the position delta exceeds a threshold (e.g., `PLAYER_SPEED * 0.8` per frame), use the run animation. This is a client-side heuristic and does not require protocol changes.
6. **Q6: Performance on mobile.** The spec targets desktop GPUs. Mobile integrated GPUs (Adreno, Mali) may struggle even at Low settings. **Recommendation:** Test on at least one mobile device during Phase 3.5. If performance is unacceptable, add a "Mobile" preset below Low, or reduce the asset quality further for mobile user agents.

### Risks

| Risk                                              | Severity | Likelihood | Mitigation                                                                            |
| ------------------------------------------------- | -------- | ---------- | ------------------------------------------------------------------------------------- |
| Suitable CC0 building assets not found            | Medium   | Medium     | Fallback: enhance procedural geometry with PBR materials instead of replacing mesh    |
| Mixamo licensing changes                          | Low      | Low        | Keep the procedural `AvatarModel` as fallback; have a CC0 humanoid alternative ready  |
| Post-processing kills performance on low-end GPUs | High     | Medium     | Post-processing is off at Low/Medium; only enabled at High/Ultra. Per-setting toggle. |
| GLB file size bloats repository                   | Medium   | High       | Compress GLB with gltf-transform; monitor repo size; consider Git LFS if >500MB       |
| Animation retargeting fails                       | Medium   | Low        | Use Mixamo's standard skeleton; if custom mesh, retarget once in Blender and bake     |
| Texture VRAM exceeds budget                       | Medium   | Medium     | Per-setting texture resolution; dispose unused variants; measure with dev tools       |
| HDRI not supported on some WebGL2 devices         | Low      | Low        | Detect HDR support; fall back to no environment map; use procedural lighting instead  |
| Frame time spikes during setting switch           | Medium   | Medium     | Reconfigure lazily; show a brief "Applying..." overlay during transition              |

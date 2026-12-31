# MakeHuman characters

Tools that turn MakeHuman bodies and community items into the files the game ships (TASK-062). They are
developer tools: the build, CI and the game never run them.

```
downloaded library ──> build_meshes.py ──> raw meshes ──> pack.mjs ──> bodies/, worn/, textures/
 (outside the repo)     (Blender + MPFB)   (temp folder)                and wornAssets.json
                                                                              │
catalog.json ───────────────────────────────────────────> build-catalog.mjs ──┴─> shop items, names,
                                                                                  visuals, credits, SQL
```

`catalog.json` and `cloth.json` are the files edited by hand. The first says which items ship, their slot, credit, size limits,
shop, price and names.

| File                 | Role                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| `catalog.json`       | `bodies`, `eyes`, `items`, and `wears`, which maps the 30 shop items from before TASK-062 to an asset. |
| `rigs.json`          | Node hierarchy of the two skeletons the animation clips expect. Written once by `extract-rigs.mjs`.    |
| `build_meshes.py`    | In Blender: fits each item to both bodies and dumps meshes and weights.                                |
| `rig.mjs`            | Moves a MakeHuman body onto one of those skeletons.                                                    |
| `face.json`          | The face shapes and the CC0 ARKit targets each one is made of.                                         |
| `build_face.py`      | In Blender: how every shape moves the skin, lashes, brows, teeth and tongue; where the eyes are.       |
| `canonical-rig.mjs`  | The one skeleton of both bodies, and how to move poses of the two old ones to it.                      |
| `upgrade-bodies.mjs` | Gives the packed bodies that skeleton, the face, twist and eye joints, teeth and a tongue.             |
| `gltf-tools.mjs`     | Shared glTF reading and writing.                                                                       |
| `pack.mjs`           | Simplifies, separates layers, marks the skin that a garment hides, and writes GLB and WebP files.      |
| `build-catalog.mjs`  | Writes `makehumanItems.ts`, `wornVisuals.json` and `ATTRIBUTION.md`; with `--seed`, also the SQL rows. |
| `cloth.json`         | Which garments move as cloth, their fabric and their loose parts. Edited by hand.                      |
| `build-cloth.mjs`    | Writes the simple mesh of each of them, `worn/<item>.<sex>.cloth`, and `clothGarments.json`.           |
| `clothGrid.mjs`      | How a loose part becomes a grid.                                                                       |

## Add or change an item

1. Download the item from its MakeHuman community page into the library folder. Read the licence on the
   page: only CC0 and CC-BY are accepted. Leave out real brands, characters from films or comics, weapons,
   nudity and heels.
2. Add it to `items` in `catalog.json`. `shop.id` starts with its slot. A dress, suit or outfit has an id
   that starts with `full-` and goes in the `top` slot.
3. Build the mesh. Blender 4.5 needs the MPFB extension and its system assets pack:

   ```sh
   blender --background --python-exit-code 1 --python scripts/makehuman/build_meshes.py -- \
     scripts/makehuman/catalog.json LIBRARY RAW male      # and again with `female`
   ```

4. Pack it. Without `--only`, everything in the catalogue is packed again.

   ```sh
   node scripts/makehuman/pack.mjs RAW LIBRARY --only top-1606
   ```

5. Look at it on both bodies with the development server:
   `/?characterProbe=1&model=kate&worn=top-1606&cam=front` (and `model=remy`, `cam=back`).
6. Write the generated files and build a temporary SQL seed. The seed includes every MakeHuman shop
   item. Copy only the new rows into a new migration and update the catalog parity test and local
   verification counts. Applied migrations are immutable.

   ```sh
   node scripts/makehuman/build-catalog.mjs --seed /tmp/makehuman-shop-seed.sql
   node scripts/makehuman/build-catalog.mjs --check
   node scripts/verify-assets.mjs
   ```

7. If a part of it hangs loose, add it to `cloth.json` as [below](#cloth). Run that step too when a garment that is there is packed again.

An item id is stored in players' accounts. Do not rename or remove one that has shipped.

## Cloth

A garment in `cloth.json` moves as cloth (TASK-096). `parts` are `skirt`, `coat`, `hem`, `ends` (of a scarf), `legLeft`, `legRight`, `sleeveLeft` and `sleeveRight`;
`fabric` is one of `apps/web/src/game/cloth/fabrics.ts`. It needs no Blender.

```sh
node scripts/makehuman/build-cloth.mjs --only bottom-1727 --verbose   # prints the gap to the body, row by row
node scripts/makehuman/build-cloth.mjs --check                        # are the files those of the list and the meshes?
```

Look at it on both bodies, walking and sitting: `/?characterProbe=1&bench=1&worn=bottom-1727&grid=1`. A mesh with loose layers may not work;
leave it out, and it follows the bones.

## Pyjama

The pyjama (TASK-098) has the meshes of `top-1800` and `bottom-1809` with a fabric of its own. It is not an item of the catalog.

```sh
node scripts/makehuman/build-pyjama.mjs   # paints both textures again
```

## Pack the bodies again

`pack.mjs` writes bodies on the old skeletons. `upgrade-bodies.mjs` finishes them; it needs the
[ARKit face units](https://static.makehumancommunity.org/assets/assetpacks/faceunits01.html) (CC0) unpacked in
`LIBRARY/faceunits01`, and refuses a body that is already finished.

```sh
blender --background --python-exit-code 1 --python scripts/makehuman/build_face.py -- \
  scripts/makehuman/catalog.json LIBRARY RAW male      # and again with `female`
node scripts/makehuman/upgrade-bodies.mjs RAW LIBRARY --from PACKED_BODIES
node --test scripts/test-canonical-rig.mjs
```

## Shoulder fit preview (TASK-099)

The approved macros are male 0.75 and female 1. A macro change needs the full mesh, face, pack, canonical upgrade and cloth pipeline below; never use the preview shortcut to change shape. For pivot-only experiments on the current two meshes, `node scripts/makehuman/upgrade-bodies.mjs --rebind --from ORIGINAL` reads a directory of canonical bodies and rewrites the shipped skeletons without rebuilding the face or splitting weights again. A change of `twistWeights.ts` needs `upgrade-bodies.mjs RAW LIBRARY --from PACKED` instead, with the output of `pack.mjs`. Keep the originals separately. Run `node scripts/makehuman/build-cloth.mjs` afterwards. `node scripts/makehuman/joint-map.mjs OUTPUT` prints bind landmarks in cm and writes front, side and top projections to an existing directory. Refit the offsets before using another body shape.

## Rules the files follow

- Both bodies carry the canonical skeleton. The order of its joints never changes, because worn files refer
  to them by number; new joints go at the end. Body ids stay `remy` (man) and `kate` (woman) because accounts store them.
- A worn file has no skeleton. It is bound to the body at run time. Its coverage mask omits
  trailing zero bytes, which the runtime fills back in. The body and texture formats are unchanged.
- The body's underwear is part of its skin texture.
- Textures that take a player colour are grey with a fixed average brightness; the colour is multiplied in.

Downloaded files are untrusted. The scripts read them as mesh, image and material data only; keep them
outside the repository.

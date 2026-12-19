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

`catalog.json` is the only file edited by hand. It says which items ship, their slot, credit, size limits,
shop, price and names.

| File                | Role                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| `catalog.json`      | `bodies`, `eyes`, `items`, and `wears`, which maps the 30 shop items from before TASK-062 to an asset. |
| `rigs.json`         | Node hierarchy of the two skeletons the animation clips expect. Written once by `extract-rigs.mjs`.    |
| `build_meshes.py`   | In Blender: fits each item to both bodies and dumps meshes and weights.                                |
| `rig.mjs`           | Moves a MakeHuman body onto one of those skeletons.                                                    |
| `pack.mjs`          | Simplifies, separates layers, marks the skin that a garment hides, and writes GLB and WebP files.      |
| `build-catalog.mjs` | Writes `makehumanItems.ts`, `wornVisuals.json` and `ATTRIBUTION.md`; with `--seed`, also the SQL rows. |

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

An item id is stored in players' accounts. Do not rename or remove one that has shipped.

## Rules the files follow

- A body carries the exact bones, names and rest rotations of the previous character, so every clip plays
  as it is. Body ids stay `remy` (man) and `kate` (woman) because accounts store them.
- A worn file has no skeleton. It is bound to the body at run time. Its coverage mask omits
  trailing zero bytes, which the runtime fills back in. The body and texture formats are unchanged.
- The body's underwear is part of its skin texture.
- Textures that take a player colour are grey with a fixed average brightness; the colour is multiplied in.

Downloaded files are untrusted. The scripts read them as mesh, image and material data only; keep them
outside the repository.

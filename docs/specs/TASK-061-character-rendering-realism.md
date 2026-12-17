# TASK-061 — Character Rendering Realism

## 1. Title and task ID

TASK-061 covers incremental rendering improvements under the existing art direction. The owner
brief supplies the scope. The implementation starts from main at 16cbd88.

## 2. Context

PR #53 shipped planar and water reflections. PR #54 shipped the wardrobe, spring/cloth runtime,
face-bound facial hair and outfit synchronization. Existing recordings place the highest reflection
cost on the Ultra mall floor. Character captures show opaque eyelash ribbons, authored haircut
edges and wide facial-hair cards. The skin meshes have no facial morph targets.

## 3. Goal

Improve the face construction and hair silhouette of Remy and Kate. Preserve the existing preset
identity, skin weights, animation, wardrobe and appearance fields.

## 4. Functional requirements

- Refine nose and lower-face geometry in bind space. Retain the source asset's UVs and weights.
- Restore authored strand detail and opacity on native hair. Fit the procedural scalp layer at the
  hairline. Keep selectable styles, dyes and accessory attachments.
- Shape facial-hair cards to follow the face. Keep the existing clean-shaven, stubble, moustache
  and beard selections.
- Audit PBR surfaces and target mall reflection work through the existing planar pass.
- Evaluate a WebGPU migration against the shipped materials and effects.

## 5. Non-functional requirements

Use the current dependencies, assets, quality presets and source-of-truth documents. Verify all
four presets. Use the existing threshold of at most 10% lower mean FPS and 15% higher p95 frame time
for matched maps. Record results for each hardware and scene.

## 6. Out of scope

Identity and rig replacements, commercial assets, network and persistence edits, canonical art
direction changes, CI, deployment, and a production renderer migration.

## 7. Affected modules and files

Character model and tint, cosmetic hair dyes, wardrobe hair and fabrics, the mall planar
reflection and graphics settings, the character probe, and the documentation listed below.

## 8. Data and API contracts

Existing appearance indices, shop equipment and save formats remain valid.

## 9. Security considerations

The changes operate on rendering data supplied by the existing asset and appearance paths.

## 10. Free-tier and deployment impact

Local evaluation with existing assets and tools. No paid services or deployment.

## 11. Acceptance criteria

- Verify clean-shaven geometry and facial hair from front, three-quarter, profile and rear cameras.
- Verify native and selectable hairstyles, headwear, and character motion using the existing probe.
- Verify equivalent gameplay scenes on each tier with matched captures and counters.
- Run the full repository gate and document any unverified conditions.

## 12. Test scenarios

Run the character lab for Remy and Kate at close and gameplay distances, with facial-hair and
hairstyle variations. Capture before/after renders at the same camera and lighting. Run the existing
FPS benchmark on the plaza and mall and use the repository thresholds.

## 13. Open questions and assumptions

The brief is the authority for the stylistic target. Existing source geometry and optional face
wear limit how far the silhouettes can move safely. Keep changes local and inspect profile views.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** [Characters](../game/characters.md)
- **Engineering Manual:** [Rendering and performance](../technical/rendering-performance.md)
- **Historical records:** [Task record](../tasks/TASK-061.md)
- **Validation:** `pnpm docs:check`, `pnpm check` and matched runtime captures.

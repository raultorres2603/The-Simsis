# TASK-063 — MakeHuman wardrobe expansion

Reuse the existing MakeHuman importer, fitting room and shop slots to add distinct options from the
community library. Prioritize wearable meshes with a documented CC0 or CC BY declaration, no branded
or franchise content, and clean fits on both bodies. The total MakeHuman pack must stay below 64 MiB.

Use the hand-maintained catalog, generated wardrobe manifests and credits, and an additive shop seed.
Keep existing prices, item IDs, appearance indexes and saved outfits compatible. Skin and morph
entries need a separate design because the current appearance contract stores fixed palette indexes
and uses the same fitted meshes across all accounts.

Acceptance checks: both bodies resolve every new item and its files, selected items are checked
visually in the character probe, both languages have names, and the shop seed matches the shared
catalog while keeping earlier rows. Run the asset verifier and the repository quality checks.

## Follow-up audit

Review the 456 remaining entries which initially appeared to have source meshes and a compatible
category. Record a disposition per source ID. Check official metadata, referenced files, the content
of the source previews and textures, and both fitted bodies. Use the existing equipment slots, make
the previous shop seed immutable, and count the actual packed bytes before selecting the final set.
When verified candidates exceed the remaining asset budget, prioritize distinct looks and coverage
across shops and slots. Retain the per-entry audit for subsequent releases.

## 14. Documentation impact

- Documentation required: yes
- Engineering Manual: Update asset licensing, persistence and testing. Update the MakeHuman import guide.
- Game Codex: Update the character guide with the additional shop options.

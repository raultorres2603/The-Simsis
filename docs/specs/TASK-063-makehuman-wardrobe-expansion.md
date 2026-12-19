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

## Pack performance follow-up

Compare the same deferred pieces on the same two avatars with the current GLBs and with lossless
GLB metadata compaction. Evaluate total pack size, bytes fetched with cold browser caches,
character-probe frame timings and matching renderer counters and screenshots. Treat timing shifts
within run-to-run variation as a tie. Prefer smaller transfers if rendering is equivalent.
The 64 MiB cap applies to the earlier import. Raise it for the follow-up only to the whole MiB
needed by the verified selection. Retain the per-file cap and on-demand loading.

The existing decoder zero-pads short coverage masks. Omit only trailing zero bytes from wearable
masks, keeping every decoded bit and the binary geometry chunks unchanged. Leave bodies and
texture files at their existing quality. The existing catalog and all earlier migration rows
must remain compatible. Add a migration containing only the newly approved shop options.

Acceptance: compare complete decoded coverage masks and binary chunks; visually check candidates
on both bodies and retain suitable pieces; verify the generated manifest, credits and catalog; run
`pnpm check` and apply the new seed to a disposable database before testing catalog access and
purchase/equip. Roll back the content import and cap together if the selection fails review.

## 14. Documentation impact

- Documentation required: yes
- Engineering Manual: Update asset licensing, persistence and testing. Update the MakeHuman import guide.
- Game Codex: Update the character guide with the additional shop options.

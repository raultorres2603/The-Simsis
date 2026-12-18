# TASK-063 — MakeHuman Wardrobe Expansion

- [Specification](../specs/TASK-063-makehuman-wardrobe-expansion.md)
- [Character guide](../game/characters.md#bodies-hair-and-clothes-task-062)
- [Asset credits](../../apps/web/public/assets/makehuman/ATTRIBUTION.md)

## Library audit

The original 2,337-row community catalog includes 301 entries already used by the game. The
2,036 remaining entries comprise 852 wearable meshes, 907 materials, 139 skins and 138 morph targets.

The first wearable shortlist contained 32 candidates. Of those, three overlapped existing shop
options, two lacked a usable mesh in the downloaded folder, and one jacket failed conversion due to
its source metadata encoding. Twenty-six fitted to both bodies. The visual pass shortlisted 12 and
set aside the other 14 for issues including clipping, missing referenced materials, hairstyle fit
and possible branding. The 12 items use the existing clothing, barber and accessory shops.

The author, title, licence declaration and source files for all 12 items match the
[official MakeHuman metadata index](https://files.makehumancommunity.org/sites/default/files/assets.json).
The credits retain versioned attribution where the source file specifies a version. The Messy Bun credit includes
Rehman from the source header and Umongus from the community listing.

## Verification

- The generated shop catalog and wardrobe manifests preserve existing entries. Both avatars can
  resolve each of the 12 additional options.
- The desktop character probe rendered the selected items on both Kate and Remy in several outfits.
  This pass used static poses and WebGL2.
- The asset verifier measured 62,989,020 bytes against the 67,108,864-byte MakeHuman cap.
- A disposable PostgreSQL instance kept the 318 original catalog rows intact after migration and
  exposed the 12 new rows to authenticated users. The local schema and permission checks passed.

## Remaining work

The bulk counts above come from the inventory. They do not represent individual fit approvals.
Additional wearable meshes still need individual review. Alternate materials require an identified
compatible mesh and texture rights. Skin and shape options require separate creator and compatibility
work before they can be released.

## 456-entry follow-up

The follow-up checked 456 source records and the material declarations against the community index.
Two hundred ninety-one candidates were packed for both avatars and reviewed with front and rear
bind-pose contact sheets. The others had missing or damaged references, third-party content,
unsupported geometry or equipment placement, or a failed mesh conversion. The per-source audit
records holds for appearance, equipment behavior, rights, overlap and the available size budget.

The selection adds 50 items, including nine one-piece outfits and five haircuts. It uses the
existing slots and creates 50 new shop rows. No earlier shop rows, prices or avatar asset files
change. Credits use the public listing and include additional names from source headers where they identify
a separate credit or a fuller name. For legacy MakeClothes headers with the default AGPL3 text,
the public listing supplies the item licence. See the [MakeClothes export documentation](https://static.makehumancommunity.org/assets/creatingassets/makeclothes/clothes.html).

The verifier measured 67,052,862 bytes across 1,334 MakeHuman files, against the 67,108,864-byte
limit. A disposable PostgreSQL instance preserved the previous 330 rows. It exposed all 380 rows to
authenticated users and passed the local permission checks. An authenticated test purchase debited
640 coins and equipped a haircut and a nose stud.

All 100 new GLBs decoded with valid indices and skin weights. All 55 new WebP files decoded within
their configured texture sizes. The desktop game probe identified four candidates with issues that the
bind-pose previews did not show. The follow-up replaces them with other screened candidates.
Representative final outfits rendered on Kate and Remy in the desktop probe using WebGL2. The
test covered static poses and selected clothing combinations. It did not cover all animations,
all combinations, mobile, multiplayer or hosted database behavior.

# ADR-0005 — ShareTextures manual intake and transformation-only redistribution

> **Status:** accepted
> **Date:** 2026-12-08
> **Owner:** product
> **Last reviewed:** 2026-12-08
> **Source of truth:** `docs/specs/TASK-017-prop-fidelity.md`
> **Related spec:** `docs/specs/TASK-017-prop-fidelity.md`
> **Related code:** `apps/web/src/game/loaders/assetManifest.ts`, `scripts/prepare-prop-fidelity-assets.py`, `scripts/fetch-prop-fidelity-scripted.py`, `scripts/verify-assets.mjs`
> **Deciders:** User (provider approval, 2026-12-08), Orchestrator, Implementer
> **Supersedes:** none
> **Superseded by:** none

## Context

TASK-017 needs photographic roof, wood, mineral, metal, fabric, and soil surfaces for the remaining
non-character world props. ShareTextures was nominated by the user as the primary source for those
groups. Its asset pages dedicate downloadable assets under **CC0 1.0** through the site terms (§1),
which permits modification and distribution, but the same terms prohibit automated or bulk
downloading, API use, scraping, hotlinking, direct-download redistribution, and embedded download
flows. The platform therefore grants a licence that the site's access rules require us to exercise
manually.

The project is zero-cost and card-free. It also has an established policy of shipping only
same-origin, optimized derivatives, with a machine-readable manifest, notices, and a verifier. A
new provider must fit that policy without adding a runtime dependency, an account, a paid tier, or a
script that contacts the provider.

## Decision

1. **Manual, named-page intake only.** The operator obtains each approved ShareTextures group through
   an ordinary interactive browser download from the exact asset page listed in the specification.
   No script, browser automation, API call, console fetch, download manager, hotlink, account,
   Patreon, Google Drive, cloud mirror, or direct-file URL is used. The operator may choose only the
   named primary page; there is no alternate ShareTextures page.
2. **The repository never stores raw downloads or direct file URLs.** Raw ZIPs stay outside Git and
   the container context. The manifest records the asset-page URL, actual retrieval date, sanitized
   received basenames/bytes/SHA-256, and a downloader note. It must not contain a ShareTextures
   `downloadUrls` value or any direct asset-file URL. The verifier rejects both.
3. **Only transformed derivatives ship.** An offline converter with no network capability reads the
   allowed image members from the local archives, validates them, applies the deterministic recipe,
   and writes exactly the committed WebP paths. It fails closed on any missing evidence, hash
   mismatch, path traversal, encryption, duplicate name, symlink, unexpected member, truncated
   input, or cap overflow.
4. **Closed fallback map.** If a ShareTextures group cannot be selected (page unavailable, CC0
   absent, login/payment required, required map missing, ambiguous normal convention, or malformed
   archive), that whole group uses the named Poly Haven fallback from the specification. A group
   never mixes providers, and no fourth provider or unlisted substitute is allowed.
5. **Same-origin runtime only.** The browser fetches only committed `/assets/textures/**` WebP files.
   No ShareTextures request occurs at runtime, in CI, in the container, or in the preparation
   utilities.
6. **Attribution stays complete.** The notices state the CC0 permission and the platform's
   manual-access/no-hotlink restrictions, with the asset page, retrieval date, intake method,
   modifications, and derivative hashes for every group.

## Consequences

### Positive

- Uses a user-approved photographic provider while respecting its access rules.
- Keeps the zero-cost, no-account, same-origin runtime contract.
- Gives reviewers reproducible hashes, dates, and page evidence without redistributing raw sources.
- Keeps the conversion path deterministic and testable with sockets disabled.

### Negative

- Intake is manual and slower than a scripted download.
- A provider terms change can force a whole group to its fallback, and the fallback imagery may not
  match the primary's semantic intent exactly.
- The manual step remains an operational prerequisite for regenerating derivatives, not for building
  or running the committed app.

### Neutral

- Python 3/Pillow remains an opt-in host tool; the committed outputs build and run without it.
- The fallback policy is mechanical and recorded in the source-selection and provenance evidence.

## Alternatives considered

| Alternative                                        | Why rejected                                                                                                              |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Script or browser automation against ShareTextures | The terms prohibit automated/bulk access and API use.                                                                     |
| Hotlink or list direct ShareTextures file URLs     | The terms prohibit hotlinking and direct-download redistribution; the project also requires same-origin WebP derivatives. |
| Patreon or Google Drive "easy download"            | Paid/account-gated flow outside the zero-cost, no-account policy.                                                         |
| Download another provider instead                  | The user nominated ShareTextures, and the closed fallback map is the only approved substitution.                          |
| Commit raw ZIPs or source PNGs                     | Redistributes raw sources, bloats the bundle, and bypasses the derivative/cap policy.                                     |
| Derive pseudo-PBR detail procedurally instead      | Does not deliver the requested photographic fidelity; TASK-016 already established the photographic pipeline.             |

## Links

- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md)
- [ShareTextures terms](https://www.sharetextures.com/p/terms) and [license page](https://www.sharetextures.com/p/license)
- [TASK-017 specification](../specs/TASK-017-prop-fidelity.md)
- [TASK-017 evidence](../reviews/TASK-017/evidence.md)
- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts)
- [`prepare-prop-fidelity-assets.py`](../../scripts/prepare-prop-fidelity-assets.py)
- [`fetch-prop-fidelity-scripted.py`](../../scripts/fetch-prop-fidelity-scripted.py)
- [`verify-assets.mjs`](../../scripts/verify-assets.mjs)

# TASK-018 — Asset-source registry evidence

Implementation evidence for
[`docs/specs/TASK-018-asset-source-registry.md`](../../specs/TASK-018-asset-source-registry.md),
recorded in the worktree `/var/home/raultorraco/.local/share/opencode/worktree/4b30af/task018-source-registry`
on branch `docs/asset-source-registry` on 2026-12-09. The branch was rebased onto `main` at
`15562ba` (merged TASK-017, PR #5); the pre-implementation tip was `e4b4591` and the worktree was
clean.

## Result summary

- **Registry (AC-02…AC-05, AC-08, AC-11):** `docs/technical/assets-licensing.md` now carries the
  five-class registry, nine provider/candidate rows, the exact required provider links, the
  seven-row rejection register, the common intake record, and the 3DAssets.dev agent discovery rules.
  Current inventory text remains **68 files, 16,253,850 bytes**, with the **20,524,092-byte**
  absolute cap and the TASK-017 ShareTextures/manual-provenance policy intact.
- **ADR (AC-06, AC-12):** `docs/adr/ADR-0006-asset-source-registry.md` is accepted, template
  compliant, indexed, and explicitly non-superseding of ADR-0001 and ADR-0005.
- **Config (AC-07, AC-09, AC-15):** `opencode.json` gains exactly the approved
  `mcp.servers.3dassets` object. Mixamo, `$schema`, and `default_agent` are byte-preserved; the
  config parses; `opencode mcp list` reports `3dassets connected`.
- **Live reads (AC-09, AC-14):** one credential-free MCP `search_assets` call and one REST search
  plus one REST detail call returned HTTP 200 on 2026-12-09 with per-asset `license.slug: cc0-1.0`.
- **Gates (AC-13, AC-15):** `corepack pnpm docs:check`, `corepack pnpm format:check`, and
  `corepack pnpm check` all exited 0.
- **Scope (AC-10):** no product, asset, manifest, notice, package, lockfile, container, CI, or
  deployment file changed; no asset was downloaded and the verifier still reports 68 files.

## Baseline and rebase

| Item                        | Value                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------- |
| Worktree                    | `/var/home/raultorraco/.local/share/opencode/worktree/4b30af/task018-source-registry` |
| Branch                      | `docs/asset-source-registry`                                                          |
| Base `main`                 | `15562ba` — `feat: photographic PBR materials … (TASK-017) (#5)`                      |
| Pre-implementation tip      | `e4b4591` — `docs: clear TASK-018 gate and record dispatch`                           |
| OpenCode                    | v2.4.6                                                                                |
| ADR-0005                    | present and indexed before editing; ADR-0006 was the next free number                 |
| Maintained inventory before | 68 unique files, 16,253,850 bytes, absolute cap 20,524,092 B                          |
| Maintained inventory after  | unchanged; verifier reports the same values                                           |

`git status --short` before edits was empty, so the implementation diff starts from the clean
Orchestrator/spec tip.

## Documentation changes

| Path                                         | Change                                                                                                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/technical/assets-licensing.md`         | Registry classes, rules, common intake record, provider table, required links, rejection register, 3DAssets.dev agent rules, policy/intake/verification/related-sources links, metadata refresh. |
| `docs/adr/ADR-0006-asset-source-registry.md` | New accepted ADR with context, decision, runtime boundary, compliance, consequences, alternatives, and links.                                                                                    |
| `docs/adr/README.md`                         | ADR-0006 index row; `Last reviewed` refreshed.                                                                                                                                                   |
| `opencode.json`                              | Exactly one `mcp.servers.3dassets` object.                                                                                                                                                       |
| `docs/reviews/TASK-018/evidence.md`          | This evidence file.                                                                                                                                                                              |

No other file was intentionally changed. `AGENTS.md`, `.opencode/agents/**`, the canonical
handbook, art direction, Game Codex, templates, and ADR-0001 through ADR-0005 are untouched.

## Commands and results

The host uses Corepack because `npx pnpm` is unreliable on this machine (the TASK-017 evidence
records the same constraint).

### Narrow documentation gates

| Command                      | Result                                                                                        |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| `corepack pnpm docs:check`   | `docs:check: OK (98 docs, 818 internal links, 27 external links skipped, 0 warnings)`, exit 0 |
| `corepack pnpm format:check` | `All matched files use Prettier code style!`, exit 0                                          |

### Full quality gate

Command: `corepack pnpm check` → exit 0. Exact sequence and results from the run log:

```text
$ pnpm format:check && pnpm docs:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
$ prettier --check .
Checking formatting...
All matched files use Prettier code style!
$ node scripts/check-docs.mjs
docs:check: OK (98 docs, 818 internal links, 27 external links skipped, 0 warnings)
$ eslint .
$ turbo run typecheck
 Tasks:    6 successful, 6 total
$ turbo run test
@the-simsis/validation:test: Test Files 1 passed (1) / Tests 21 passed (21)
@the-simsis/web:test: Test Files 24 passed (24) / Tests 265 passed (265)
@the-simsis/game-config:test: Test Files 7 passed (7) / Tests 77 passed (77)
$ turbo run build
 Tasks:    3 successful, 3 total
```

The `check` run used Turbo cache hits for typecheck, tests, and build; the replayed logs are the
current TASK-017 state, which this task does not touch. The web build emitted only the pre-existing
chunk-size warning.

### Asset baseline check

Command: `node scripts/verify-assets.mjs` → exit 0.

```text
68 files, 16253850 bytes total (cap 20524092 B; net +1992632 B of 4 MiB)
…
All checks passed.
```

This confirms no asset, manifest, notice, or budget changed.

## OpenCode config verification

JSON validity:

```sh
python3 -m json.tool opencode.json > /tmp/opencode/task018-opencode-pretty.json
# JSON OK
```

Structural assertions compared the working file with `git show main:opencode.json`:

```text
top-level keys equal: True
schema unchanged: True
default_agent unchanged: True
mixamo unchanged: True
3dassets: {'type': 'remote', 'url': 'https://3dassets.dev/mcp', 'oauth': False}
3dassets keys: ['oauth', 'type', 'url']
forbidden keys present: []
```

The complete tracked diff for the config is only the new object:

```diff
@@ -12,6 +12,11 @@
         "environment": {
           "MIXAMO_CDP_URL": "http://127.0.0.1:9224"
         }
+      },
+      "3dassets": {
+        "type": "remote",
+        "url": "https://3dassets.dev/mcp",
+        "oauth": false
       }
     }
   }
```

`git diff --check` exited 0 (no whitespace errors or conflict markers).

`opencode mcp list` run from the worktree on 2026-12-09:

```text
✓ 3dassets  connected
✓ brevo     connected
✓ browse    connected
✓ context7  connected
✓ github    connected
✓ mixamo    connected
✓ render    connected
✓ supabase  connected
```

`3dassets` is connected without authentication, a key, a header, or an OAuth flow. One earlier
invocation immediately after the config write returned `No MCP servers configured`; after the
config hot-reload the repeat above reported the entry as connected. The transient first read is
recorded rather than hidden.

Rollback drill (disposable copy, not the working file):

```text
after removal servers: ['mixamo']
valid JSON: True mixamo present: True 3dassets present: False
restored config assertion: exact approved entry present, mixamo unchanged
```

## MCP and REST smoke (2026-12-09 UTC)

No account was created, no key was sent, no write/account tool was called, and no GLB was
downloaded. The 3DAssets.dev responses are untrusted external data; only status, slug, license, and
rate-limit facts are recorded.

Commands used (OpenCode v2.4.6; headers inspected in the temporary files named below):

```sh
# MCP Streamable HTTP: initialize, tools/list, then one read tools/call.
curl -sS -D - 'https://3dassets.dev/mcp' \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_assets","arguments":{"q":"crate","limit":2}}}'

# REST search and one detail, no authorization header.
curl -sS -D /tmp/opencode/task018-search-headers.txt \
  'https://3dassets.dev/api/v1/assets?q=crate&limit=3' \
  -o /tmp/opencode/task018-search.json
curl -sS -D /tmp/opencode/task018-detail-headers.txt \
  'https://3dassets.dev/api/v1/assets/public-aquarium-and-marine-centre-spare-pump-crate-689322fe' \
  -o /tmp/opencode/task018-detail.json
```

### MCP Streamable HTTP

Endpoint: `https://3dassets.dev/mcp`, no authorization header.

| Step                                                 | Result                                                                                                                                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initialize`                                         | HTTP 200, `protocolVersion: 2025-06-18`, `serverInfo.name: 3dassets`, no session credential                                                                                                    |
| `tools/list`                                         | HTTP 200; read tools include `search_assets`, `get_asset`, `search_packs`, `get_pack`, `list_categories`, `list_tags`, `list_licenses`; write/account tools are advertised but were not called |
| `tools/call search_assets` with `q=crate`, `limit=2` | HTTP 200; result text reports `total: 488`; first result is a published catalogue item with license `CC0 1.0 Universal`                                                                        |

### REST search and detail

**Search:** `GET https://3dassets.dev/api/v1/assets?q=crate&limit=3`, no authorization header.

| Field / header        | Observed value                    |
| --------------------- | --------------------------------- |
| HTTP status           | 200                               |
| Response date         | 2026-12-09 08:15:04 GMT           |
| `data` envelope       | array, length 3                   |
| `RateLimit-Limit`     | 10000                             |
| `RateLimit-Remaining` | 9999                              |
| `RateLimit-Reset`     | 56                                |
| Returned licenses     | all three `license.slug: cc0-1.0` |
| `attributionText`     | absent on all three results       |

**Detail:** `GET https://3dassets.dev/api/v1/assets/public-aquarium-and-marine-centre-spare-pump-crate-689322fe`
for the first search result.

| Field / header        | Observed value                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HTTP status           | 200                                                                                                                                                                      |
| Response date         | 2026-12-09 08:15:11 GMT                                                                                                                                                  |
| `data` envelope       | object                                                                                                                                                                   |
| `status`              | `published`                                                                                                                                                              |
| `license.slug`        | `cc0-1.0`                                                                                                                                                                |
| `license.url`         | `https://creativecommons.org/publicdomain/zero/1.0/`                                                                                                                     |
| `license.name`        | `CC0 1.0 Universal`                                                                                                                                                      |
| `attributionText`     | absent in this result; no attribution was invented                                                                                                                       |
| `contributor`         | returned object with `name`, `username`, and `url`                                                                                                                       |
| `stats` keys          | `animations`, `boundingBox`, `extensionsUsed`, `fileSize`, `hasDraco`, `hasKTX2`, `hasMeshopt`, `materials`, `meshes`, `sizeMeters`, `textures`, `triangles`, `vertices` |
| `RateLimit-Remaining` | 9998                                                                                                                                                                     |

The detail URL is the canonical asset page, not a direct file URL. No `cdnUrl`, `downloadUrl`,
thumbnail, poster, usage snippet, or GLB content is reproduced here.

## External link audit

All links were requested on 2026-12-09 with `curl -sS -L -o /dev/null -w '%{http_code}'`. These are
implementation-date results, separate from the 2026-12-08 license research.

| Link                                                       | Status |
| ---------------------------------------------------------- | -----: |
| `https://polyhaven.com/license`                            |    200 |
| `https://docs.ambientcg.com/license/`                      |    200 |
| `https://www.sharetextures.com/p/terms`                    |    200 |
| `https://www.sharetextures.com/p/license`                  |    200 |
| `https://sketchfab.com/licenses`                           |    200 |
| `https://www.si.edu/openaccess`                            |    403 |
| `https://www.nasa.gov/nasa-brand-center/images-and-media/` |    200 |
| `https://3dassets.dev/license`                             |    200 |
| `https://3dassets.dev/terms`                               |    200 |
| `https://3dassets.dev/skill.md`                            |    200 |
| `https://3dassets.dev/docs/mcp`                            |    200 |
| `https://3dassets.dev/api/v1/openapi.json`                 |    200 |
| `https://www.cgbookcase.com/`                              |    200 |
| `https://3dtextures.me/`                                   |    200 |
| `https://creativecommons.org/publicdomain/zero/1.0/`       |    200 |
| `https://ambientcg.com/a/LeafSet001`                       |    200 |

The Smithsonian 403 reproduces the rate-gating recorded on 2026-12-08. It is not retried, bypassed,
or used to promote the source; the registry keeps Smithsonian as manual, per-item intake. The
CGBookcase and 3DTextures.me homepages return 200 but remain candidates because no authoritative
license page was captured.

## Negative and scope checks

- **Changed files:** `git status --short` shows only `docs/adr/README.md`,
  `docs/technical/assets-licensing.md`, `opencode.json`,
  `docs/adr/ADR-0006-asset-source-registry.md`, and `docs/reviews/TASK-018/evidence.md`.
  No file under `apps/**`, `packages/**`, `scripts/**`, `supabase/**`, `assets-src/**`,
  `apps/web/public/assets/**`, manifests, notices, package/lock files, Compose, Containerfiles, CI,
  or deployment config changed.
- **Secrets:** a scan of the changed files for authorization headers, bearer tokens, JWTs, private-key
  blocks, and API-key assignments found no secret-like pattern. The new config object has only
  `type`, `url`, and `oauth`.
- **Direct-file URLs:** `grep` over the new registry, ADR, and evidence finds no 3DAssets CDN
  host, no 3DAssets `cdnUrl`/`downloadUrl` value, and no ShareTextures direct/download/API URL. The
  only ShareTextures links are the stated terms, license, and named asset pages; the only 3DAssets
  links are the license, terms, agent guide, MCP guide, API schema, and canonical asset page.
- **No substitution or promotion:** CGBookcase and 3DTextures.me are still `per-asset-verified`
  candidates with unresolved-license reasons; SceneCrate, Fab/Quixel, 3DTexel, Mint.gg, KTX2/Basis,
  Draco/meshopt, and 8K remain `rejected`.
- **No dependency or toolchain change:** no `package.json`, `pnpm-lock.yaml`, workspace manifest,
  `.opencode/opencode.json(c)`, stdio bridge, or installed skill was added.
- **No runtime provider call:** the game bundle, Workers, Durable Objects, Supabase, build, CI, and
  containers still make no provider request; the registry and ADR state that boundary explicitly.

## Limitations

- Provider terms, prices, quotas, and catalogue licenses can change after 2026-12-08. The registry
  keeps those findings dated and requires an actual-intake recheck; it does not guarantee them.
- The Smithsonian link returns 403 to the automated audit request; that is provider rate-gating, not
  a dead link, and must not be bypassed.
- CGBookcase and 3DTextures.me remain unusable until an authoritative license/terms page and an
  exact per-set license are captured.
- The MCP server is external and non-critical. If it is unavailable, the app and repository checks
  are unaffected and an agent may use the documented read API or stop.
- The first `opencode mcp list` invocation after the config edit transiently returned no servers;
  the confirmed connected result above is the reproducible state after hot reload.

## Related evidence

- [Registry and policy](../../technical/assets-licensing.md)
- [ADR-0006](../../adr/ADR-0006-asset-source-registry.md)
- [Task record](../../tasks/TASK-018.md)
- [Specification](../../specs/TASK-018-asset-source-registry.md)

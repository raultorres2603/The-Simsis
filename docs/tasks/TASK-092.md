# TASK-092 — Production delivery from GitHub Releases

## Status

in-review

## Scope

What the owner asked for on 2026-12-29: publishing a stable GitHub Release deploys the whole game to production, at zero cost and with production as
the only hosted environment. Specified in [TASK-092](../specs/TASK-092-production-delivery.md).

## What changed

- **Added:** the workflows of release and rollback; the scripts that validate, build, migrate, deploy, check, restore and record; the one-time
  setup; a scan for secrets; a rehearsal of production in CI; the backup of the database and its restoration.
- **Changed:** CI has more checks; `/health` says which version runs; the hooks of the agents also ask before publishing or rolling back.
- **Removed:** the scripts that deployed by hand.

## Evidence

See [the evidence file](../reviews/TASK-092/evidence.md).

## Review and limitations

Nothing is deployed: the accounts of the providers need the owner. What was not tried is in the evidence file.

## Documentation impact

As listed in section 14 of the specification.

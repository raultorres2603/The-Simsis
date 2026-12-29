# TASK-093 — Evidence

Run on 2026-12-29 on this computer.

| Check                                                   | Result                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm test:release`                                     | 47 passed                                                                |
| Copy of a local Supabase through an address, as the job | Complete; the same copy with an empty `data.sql` is refused              |
| Copy of the hosted database with a false password       | Refused by the server; the password is not in the output or in the error |
| Address of the pooler                                   | `aws-1-eu-west-3` knows the project; `aws-0-eu-west-3` does not          |
| Environment `backups`                                   | Created; accepts only the branch `main`                                  |

## First copy of production, 2026-12-29

- [Run 52598654559](https://github.com/raultorres2603/The-Simsis/actions/runs/52598654559), started by hand: passed. It saved `daily-20261229194131`, 75 kB, in the
  private repository.
- It was opened with the private key of the owner and restored with `restore-backup.sh` in a new local stack. Accounts, profiles, characters, furniture,
  coins, catalog and migrations have the same count as production, and the permission check says `ok`.
- The first try stopped at `storage.buckets`: the hosted project has the storage service and the local stack has it off. With it on, it works. The
  script had changed nothing, because it runs in one transaction.
- The restored data were deleted afterwards.

## What was not tried

- The schedule, the issue of a failure, the deletion of old copies on GitHub, and a restoration in a hosted project.

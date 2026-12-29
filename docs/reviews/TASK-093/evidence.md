# TASK-093 — Evidence

Run on 2026-12-29 on this computer.

| Check                                                   | Result                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm test:release`                                     | 47 passed                                                                |
| Copy of a local Supabase through an address, as the job | Complete; the same copy with an empty `data.sql` is refused              |
| Copy of the hosted database with a false password       | Refused by the server; the password is not in the output or in the error |
| Address of the pooler                                   | `aws-1-eu-west-3` knows the project; `aws-0-eu-west-3` does not          |
| Environment `backups`                                   | Created; accepts only the branch `main`                                  |

## What was not tried

- A copy of production, its upload to the private repository, opening it with the private key, and the deletion of old ones on GitHub.
- The schedule and the issue of a failure.

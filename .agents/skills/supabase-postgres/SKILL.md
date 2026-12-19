---
name: supabase-postgres
description: Supabase and Postgres rules for queries, indexes, RLS, schema, locking, and migrations. Use when writing SQL, migrations, or RLS policies in a Supabase app.
example-prompt: "Our messages query got slow after the last migration. Find the missing index and check the RLS policy still holds."
---

# Supabase Postgres Best Practices

Supabase's Postgres optimization rule set, bundled locally. Rules across 8 categories, ordered by impact. Each reference file has a wrong example, a right example, and Supabase-specific notes where they matter.

## When to apply

- Writing SQL queries or designing a schema
- Adding or reviewing indexes
- Writing or changing Row-Level Security (RLS) policies
- Writing a migration
- Tuning a slow query or connection behavior

## Rule categories, by priority

| Priority | Category | Impact | Prefix |
|---|---|---|---|
| 1 | Query performance | CRITICAL | `query-` |
| 2 | Connection management | CRITICAL | `conn-` |
| 3 | Security & RLS | CRITICAL | `security-` |
| 4 | Schema design | HIGH | `schema-` |
| 5 | Concurrency & locking | MEDIUM-HIGH | `lock-` |
| 6 | Data access patterns | MEDIUM | `data-` |
| 7 | Monitoring & diagnostics | LOW-MEDIUM | `monitor-` |
| 8 | Advanced features | LOW | `advanced-` |

## How to use

1. Pick the category; read only the relevant `references/<prefix>-<name>.md` files. `references/_sections.md` lists all files if you need the index.
2. For a slow query: run `EXPLAIN (ANALYZE, BUFFERS)` before and after the change, and keep both outputs as evidence.
3. For RLS: a policy change is a security change. It needs a deterministic check that runs the changed behavior (a query as the affected role, asserting the rows visible) before the gate clears, per safe-code-change.
4. Migrations run against the local Supabase stack when one exists; verify there before proposing the hosted run.

Source: supabase/agent-skills (MIT), synced 2026-12-14.

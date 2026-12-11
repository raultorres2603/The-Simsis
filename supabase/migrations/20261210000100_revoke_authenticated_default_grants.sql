-- TASK-028 Slice A: tighten authenticated table privileges to the documented contract.
--
-- Supabase grants new public tables to `authenticated` with the full default privilege set
-- (select, insert, update, delete, truncate, references, trigger) and adds grants over time.
-- The initial profiles/characters migration grants only its documented list, so the extra
-- defaults survived. RLS still bounds row access, but the standing privileges exceed the
-- contract below. Plain REVOKE statements are idempotent: re-running the migration is a no-op.
--
-- Documented contract after this migration:
--   public.profiles   -> authenticated: select, insert, update
--   public.characters -> authenticated: select, insert, update, delete
--   anon              -> no table privileges (revoked in 20261204000100)
--
-- Policies, triggers, RLS flags, and the applied 20261204000100 migration are untouched.

revoke delete, truncate, references, trigger on table public.profiles from authenticated;
revoke truncate, references, trigger on table public.characters from authenticated;

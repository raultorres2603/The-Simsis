-- TASK-074: how the player sees the inner walls of their home, kept with the account.
--
-- A display preference like `locale`: the own-row policies and grants of `profiles` already cover it.
-- The values must match WALL_VIEWS in packages/game-config/src/homes.ts (homes.test.ts fails on drift).

alter table public.profiles
  add column wall_view text not null default 'half',
  add constraint profiles_wall_view_check check (wall_view in ('baseboard', 'half', 'full'));

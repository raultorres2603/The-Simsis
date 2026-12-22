-- TASK-073: every account rents a starter flat, and the payday pays the rent.
--
-- The database hands out the addresses. A building has five flats and a new one starts when every
-- other is full; nobody ever moves, so a player always finds the same home and the same neighbours.
-- Sizes and rent must match packages/game-config/src/homes.ts (homes.test.ts fails on drift).

create table public.homes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Buildings are numbered from 1 in the order they fill up; they have no row of their own.
  building integer not null,
  unit smallint not null,
  square_metres smallint not null default 65,
  -- Per game month, in euro cents.
  rent_coins integer not null default 89000,
  created_at timestamptz not null default now(),
  constraint homes_address_unique unique (building, unit),
  constraint homes_building_positive check (building >= 1),
  constraint homes_unit_range check (unit between 1 and 5),
  constraint homes_square_metres_positive check (square_metres > 0),
  constraint homes_rent_non_negative check (rent_coins >= 0)
);

alter table public.homes enable row level security;
revoke all privileges on table public.homes from anon, authenticated;
grant select on table public.homes to authenticated;

create policy homes_select_own on public.homes
for select
to authenticated
using ((select auth.uid()) = user_id);

-- Gives an account the first free flat: one left by a deleted account, or the next new one.
create or replace function public.assign_home(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_units constant integer := 5;
  -- Flats counted from 0: building 1 has 0 to 4, building 2 has 5 to 9…
  v_flat integer;
begin
  -- One at a time, or two new accounts would pick the same flat.
  perform pg_advisory_xact_lock(hashtext('public.homes'));
  if exists (select 1 from public.homes h where h.user_id = p_user) then
    return;
  end if;

  select min(c.flat) into v_flat
    from (
      select 0 as flat
      union all
      select (h.building - 1) * v_units + h.unit from public.homes h
    ) c
   where not exists (
     select 1 from public.homes h
      where h.building = c.flat / v_units + 1 and h.unit = c.flat % v_units + 1
   );

  insert into public.homes (user_id, building, unit)
  values (p_user, v_flat / v_units + 1, v_flat % v_units + 1);
end;
$$;

revoke all on function public.assign_home(uuid) from public, anon, authenticated;

create or replace function public.assign_home_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assign_home(new.id);
  return new;
end;
$$;

revoke all on function public.assign_home_for_profile() from public, anon, authenticated;

create trigger profiles_assign_home
after insert on public.profiles
for each row
execute function public.assign_home_for_profile();

-- Accounts from before this migration move in by seniority.
do $$
declare
  v_profile record;
begin
  for v_profile in select p.id from public.profiles p order by p.created_at, p.id loop
    perform public.assign_home(v_profile.id);
  end loop;
end
$$;

-- street_residents: who lives on the caller's street, the caller included. Names only, the same
-- ones every room already shows; no account id leaves the database.
-- Error codes (SQLSTATE P0001): not_authenticated
create or replace function public.street_residents()
returns table (building integer, unit smallint, display_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_per_street constant integer := 2;
  v_uid uuid := auth.uid();
  v_street integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  select (h.building - 1) / v_per_street into v_street
    from public.homes h
   where h.user_id = v_uid;

  return query
    select h.building, h.unit, p.display_name
      from public.homes h
      join public.profiles p on p.id = h.user_id
     where h.building between v_street * v_per_street + 1 and (v_street + 1) * v_per_street
     order by h.building, h.unit;
end;
$$;

revoke all on function public.street_residents() from public, anon, authenticated;
grant execute on function public.street_residents() to authenticated;

-- Older payslips had no rent.
alter table public.payslips
  add column rent_coins integer not null default 0,
  add constraint payslips_rent_non_negative check (rent_coins >= 0);

-- work_settle (service_role only): as in 20261223000100, and the payday also pays the rent. Without
-- a job there is no payday and so no rent: nobody comes back from a break in debt.
create or replace function public.work_settle(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal GAME_MONTH_SECONDS and MAX_ABSENCE_SECONDS in jobs.ts. The second is the smaller, so
  -- one call completes at most one month.
  v_month_seconds constant integer := 259200;
  v_max_absence_seconds constant integer := 86400;
  v_job public.character_jobs%rowtype;
  v_net integer;
  v_rent integer;
  v_now timestamptz;
  v_elapsed bigint;
  v_total integer;
  v_coins_after bigint;
begin
  if p_user is null then
    raise exception 'missing_user';
  end if;

  select j.* into v_job from public.character_jobs j where j.user_id = p_user for update;
  if not found then
    return jsonb_build_object('paid', false);
  end if;

  -- Read after the lock: now() is the transaction start and could be older than last_seen_at.
  v_now := clock_timestamp();
  v_elapsed := greatest(0, floor(extract(epoch from v_now - v_job.last_seen_at)));
  v_total := v_job.month_seconds + least(v_elapsed, v_max_absence_seconds);

  if v_total < v_month_seconds then
    update public.character_jobs
       set month_seconds = v_total,
           -- Whole seconds only: the fraction stays for the next call.
           last_seen_at = v_job.last_seen_at + make_interval(secs => v_elapsed)
     where user_id = p_user;
    return jsonb_build_object('paid', false);
  end if;

  select l.net_month_coins into strict v_net
    from public.job_levels l
   where l.career_id = v_job.career_id and l.level = v_job.level;
  -- Never more than the salary, so a payday cannot take savings away.
  select least(h.rent_coins, v_net) into v_rent from public.homes h where h.user_id = p_user;
  v_rent := coalesce(v_rent, 0);

  update public.wallets
     set coins = coins + v_net - v_rent
   where user_id = p_user
  returning coins into v_coins_after;
  if not found then
    raise exception 'no_wallet';
  end if;

  update public.character_jobs
     set month_seconds = v_total - v_month_seconds,
         last_seen_at = v_job.last_seen_at + make_interval(secs => v_elapsed)
   where user_id = p_user;

  insert into public.payslips (user_id, career_id, level, net_coins, rent_coins)
  values (p_user, v_job.career_id, v_job.level, v_net, v_rent);

  return jsonb_build_object(
    'paid', true,
    'career_id', v_job.career_id,
    'level', v_job.level,
    'net_coins', v_net,
    'rent_coins', v_rent,
    'coins_after', v_coins_after
  );
end;
$$;

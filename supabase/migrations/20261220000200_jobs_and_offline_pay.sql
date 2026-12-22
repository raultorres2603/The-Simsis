-- TASK-071: jobs and offline pay.
--
-- The character works while the player is away. Time is measured only here, with the database clock:
-- the room calls work_settle when an account joins and every two minutes while it stays connected.
-- Each call pays the time since the previous one if it was long enough to be an absence, and then
-- moves last_seen_at to now, so playing never earns and nothing is paid twice.
--
-- The browser never reports time, pay or level. It can read its own job and payslips and choose a
-- career through take_job. Levels must match CAREERS in packages/game-config/src/jobs.ts and the
-- three durations in work_settle must match the constants there (jobs.test.ts fails on drift).

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------

create table public.job_levels (
  career_id text not null,
  level smallint not null,
  -- Net pay of one game month (72 real hours), in euro cents.
  net_month_coins integer not null,
  -- Seconds to work at this level before the promotion; null at the top.
  promotion_seconds integer,
  primary key (career_id, level),
  constraint job_levels_level_range check (level between 1 and 5),
  constraint job_levels_pay_positive check (net_month_coins > 0),
  constraint job_levels_promotion_positive check (promotion_seconds > 0)
);

insert into public.job_levels (career_id, level, net_month_coins, promotion_seconds) values
  ('hospitality', 1, 150000, 259200),
  ('hospitality', 2, 162000, 259200),
  ('hospitality', 3, 180000, 518400),
  ('hospitality', 4, 210000, 777600),
  ('hospitality', 5, 250000, null),
  ('retail', 1, 145000, 259200),
  ('retail', 2, 156000, 518400),
  ('retail', 3, 175000, 518400),
  ('retail', 4, 215000, 777600),
  ('retail', 5, 270000, null),
  ('construction', 1, 155000, 259200),
  ('construction', 2, 175000, 518400),
  ('construction', 3, 200000, 777600),
  ('construction', 4, 235000, 1036800),
  ('construction', 5, 280000, null),
  ('health', 1, 145000, 518400),
  ('health', 2, 160000, 777600),
  ('health', 3, 220000, 1036800),
  ('health', 4, 270000, 1555200),
  ('health', 5, 350000, null),
  ('education', 1, 145000, 518400),
  ('education', 2, 160000, 777600),
  ('education', 3, 210000, 1036800),
  ('education', 4, 235000, 1296000),
  ('education', 5, 280000, null),
  ('technology', 1, 140000, 518400),
  ('technology', 2, 180000, 777600),
  ('technology', 3, 240000, 1296000),
  ('technology', 4, 310000, 1814400),
  ('technology', 5, 420000, null);

-- ---------------------------------------------------------------------------
-- Jobs and payslips
-- ---------------------------------------------------------------------------

create table public.character_jobs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  career_id text not null,
  level smallint not null default 1,
  -- Time worked at the current level.
  worked_seconds integer not null default 0,
  hired_at timestamptz not null default now(),
  -- Last time the game server saw this account connected.
  last_seen_at timestamptz not null default now(),
  constraint character_jobs_level_fk foreign key (career_id, level)
    references public.job_levels (career_id, level),
  constraint character_jobs_worked_non_negative check (worked_seconds >= 0)
);

create index character_jobs_level_idx on public.character_jobs (career_id, level);

create table public.payslips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  career_id text not null,
  level smallint not null,
  worked_seconds integer not null,
  net_coins integer not null,
  -- The level reached with this shift, or null without a promotion.
  new_level smallint,
  created_at timestamptz not null default now(),
  constraint payslips_worked_positive check (worked_seconds > 0),
  constraint payslips_net_non_negative check (net_coins >= 0)
);

create index payslips_user_created_idx on public.payslips (user_id, created_at desc);

alter table public.job_levels enable row level security;
alter table public.character_jobs enable row level security;
alter table public.payslips enable row level security;

revoke all privileges on table public.job_levels from anon, authenticated;
revoke all privileges on table public.character_jobs from anon, authenticated;
revoke all privileges on table public.payslips from anon, authenticated;

grant select on table public.job_levels to authenticated;
grant select on table public.character_jobs to authenticated;
grant select on table public.payslips to authenticated;

create policy job_levels_select_all on public.job_levels
for select
to authenticated
using (true);

create policy character_jobs_select_own on public.character_jobs
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy payslips_select_own on public.payslips
for select
to authenticated
using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- take_job: the player picks a career
-- ---------------------------------------------------------------------------

-- A new career always starts at level 1 with no time worked. Taking the current career again
-- changes nothing. Work starts counting now, so time before being hired is never paid.
-- Error codes (SQLSTATE P0001): not_authenticated, unknown_career, no_profile
create or replace function public.take_job(p_career_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_job public.character_jobs%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (
    select 1 from public.job_levels l where l.career_id = p_career_id and l.level = 1
  ) then
    raise exception 'unknown_career';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid) then
    raise exception 'no_profile';
  end if;

  insert into public.character_jobs as j (user_id, career_id)
  values (v_uid, p_career_id)
  on conflict (user_id) do update
     set career_id = excluded.career_id,
         level = 1,
         worked_seconds = 0,
         hired_at = now(),
         last_seen_at = now()
   where j.career_id <> excluded.career_id;

  select j.* into v_job from public.character_jobs j where j.user_id = v_uid;

  return jsonb_build_object(
    'career_id', v_job.career_id,
    'level', v_job.level,
    'worked_seconds', v_job.worked_seconds
  );
end;
$$;

revoke all on function public.take_job(text) from public, anon, authenticated;
grant execute on function public.take_job(text) to authenticated;

-- ---------------------------------------------------------------------------
-- work_settle: pays an absence (service_role only)
-- ---------------------------------------------------------------------------

-- Returns {"paid": false} when there is nothing to pay. The row lock makes two rooms of one account
-- settle one after the other, and the second finds no time left.
create or replace function public.work_settle(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Must equal GAME_MONTH_SECONDS, MAX_SHIFT_SECONDS and MIN_SHIFT_SECONDS in jobs.ts.
  v_month_seconds constant integer := 259200;
  v_max_shift_seconds constant integer := 86400;
  v_min_shift_seconds constant integer := 300;
  v_job public.character_jobs%rowtype;
  v_level public.job_levels%rowtype;
  v_now timestamptz;
  v_away bigint;
  v_worked integer;
  v_net integer;
  v_total integer;
  v_new_level smallint;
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
  v_away := floor(extract(epoch from v_now - v_job.last_seen_at));

  if v_away < v_min_shift_seconds then
    update public.character_jobs
       set last_seen_at = greatest(last_seen_at, v_now)
     where user_id = p_user;
    return jsonb_build_object('paid', false);
  end if;

  select l.* into strict v_level
    from public.job_levels l
   where l.career_id = v_job.career_id and l.level = v_job.level;

  v_worked := least(v_away, v_max_shift_seconds);
  v_net := floor(v_level.net_month_coins::numeric * v_worked / v_month_seconds);
  v_total := v_job.worked_seconds + v_worked;

  if v_total >= v_level.promotion_seconds then
    v_new_level := v_job.level + 1;
    v_total := v_total - v_level.promotion_seconds;
  end if;

  update public.wallets
     set coins = coins + v_net
   where user_id = p_user
  returning coins into v_coins_after;
  if not found then
    raise exception 'no_wallet';
  end if;

  update public.character_jobs
     set level = coalesce(v_new_level, level),
         worked_seconds = v_total,
         last_seen_at = v_now
   where user_id = p_user;

  insert into public.payslips (user_id, career_id, level, worked_seconds, net_coins, new_level)
  values (p_user, v_job.career_id, v_job.level, v_worked, v_net, v_new_level);

  return jsonb_build_object(
    'paid', true,
    'career_id', v_job.career_id,
    'level', v_job.level,
    'worked_seconds', v_worked,
    'net_coins', v_net,
    'new_level', v_new_level,
    'coins_after', v_coins_after
  );
end;
$$;

revoke all on function public.work_settle(uuid) from public, anon, authenticated;
grant execute on function public.work_settle(uuid) to service_role;

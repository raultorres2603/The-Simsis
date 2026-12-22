-- TASK-072: promotions are bought with gems, and in no other way (owner decision).
--
-- Working no longer promotes anyone: work_settle only pays. promote_job moves the character up one
-- position and debits public.wallets.gems, the only function that spends them. Nothing credits gems
-- yet. Prices must match CAREERS in packages/game-config/src/jobs.ts (jobs.test.ts fails on drift).

-- Price of the next position; null at the top. Ten gems per month the promotion used to take, so
-- the careers keep their balance: short and cheap, or long and expensive with a better salary.
alter table public.job_levels add column promotion_gems integer;
update public.job_levels set promotion_gems = promotion_months * 10;
alter table public.job_levels
  drop column promotion_months,
  add constraint job_levels_promotion_gems_positive check (promotion_gems > 0);

alter table public.character_jobs drop column months_at_level;
-- A payday no longer changes the position.
alter table public.payslips drop column new_level;

-- One row per promotion: gems are the premium currency, so every debit leaves a receipt.
create table public.job_promotions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  career_id text not null,
  -- The position reached.
  level smallint not null,
  gems integer not null,
  created_at timestamptz not null default now(),
  constraint job_promotions_level_range check (level between 2 and 5),
  constraint job_promotions_gems_positive check (gems > 0)
);

create index job_promotions_user_created_idx on public.job_promotions (user_id, created_at desc);

alter table public.job_promotions enable row level security;
revoke all privileges on table public.job_promotions from anon, authenticated;
grant select on table public.job_promotions to authenticated;

create policy job_promotions_select_own on public.job_promotions
for select
to authenticated
using ((select auth.uid()) = user_id);

-- promote_job: buys the next position of the current career.
-- The client names the position it is buying, so a repeated request cannot buy two: the second one
-- finds another position and fails with position_changed. The expected price is only a guard.
-- Error codes (SQLSTATE P0001): not_authenticated, no_job, position_changed, price_changed,
-- insufficient_gems
create or replace function public.promote_job(
  p_career_id text,
  p_level smallint,
  p_expected_gems integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_job public.character_jobs%rowtype;
  v_gems integer;
  v_gems_after integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select j.* into v_job from public.character_jobs j where j.user_id = v_uid for update;
  if not found then
    raise exception 'no_job';
  end if;
  if p_career_id is distinct from v_job.career_id or p_level is distinct from v_job.level + 1 then
    raise exception 'position_changed';
  end if;

  select l.promotion_gems into v_gems
    from public.job_levels l
   where l.career_id = v_job.career_id and l.level = v_job.level;
  -- The top position has no price, and there is nothing above it.
  if v_gems is null then
    raise exception 'position_changed';
  end if;
  if p_expected_gems is distinct from v_gems then
    raise exception 'price_changed';
  end if;

  update public.wallets
     set gems = gems - v_gems
   where user_id = v_uid
     and gems >= v_gems
  returning gems into v_gems_after;
  if not found then
    raise exception 'insufficient_gems';
  end if;

  update public.character_jobs set level = p_level where user_id = v_uid;
  insert into public.job_promotions (user_id, career_id, level, gems)
  values (v_uid, v_job.career_id, p_level, v_gems);

  return jsonb_build_object(
    'career_id', v_job.career_id,
    'level', p_level,
    'month_seconds', v_job.month_seconds,
    'gems_after', v_gems_after
  );
end;
$$;

revoke all on function public.promote_job(text, smallint, integer) from public, anon, authenticated;
grant execute on function public.promote_job(text, smallint, integer) to authenticated;

-- take_job: as before, without the months towards a promotion.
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
         hired_at = now()
   where j.career_id <> excluded.career_id;

  select j.* into v_job from public.character_jobs j where j.user_id = v_uid;

  return jsonb_build_object(
    'career_id', v_job.career_id,
    'level', v_job.level,
    'month_seconds', v_job.month_seconds
  );
end;
$$;

-- work_settle (service_role only): adds the time since the last call and pays a completed month.
-- Returns {"paid": false} when no month was completed. The row lock makes two rooms of one account
-- settle one after the other, so the same time never counts twice.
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

  update public.wallets
     set coins = coins + v_net
   where user_id = p_user
  returning coins into v_coins_after;
  if not found then
    raise exception 'no_wallet';
  end if;

  update public.character_jobs
     set month_seconds = v_total - v_month_seconds,
         last_seen_at = v_job.last_seen_at + make_interval(secs => v_elapsed)
   where user_id = p_user;

  insert into public.payslips (user_id, career_id, level, net_coins)
  values (p_user, v_job.career_id, v_job.level, v_net);

  return jsonb_build_object(
    'paid', true,
    'career_id', v_job.career_id,
    'level', v_job.level,
    'net_coins', v_net,
    'coins_after', v_coins_after
  );
end;
$$;

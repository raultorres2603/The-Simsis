-- TASK-071: one payslip per game month instead of one per absence (owner decision, option C).
--
-- Every hour counts, playing or away. work_settle adds the time since it last heard of the account,
-- at most 24 hours at once, and pays one whole month each time the total reaches 72 hours. The level
-- only changes on a payday, so a month is always paid at a single salary.
--
-- This replaces the rules of 20261220000200, which local databases have already applied. The two
-- durations must match packages/game-config/src/jobs.ts (jobs.test.ts fails on drift).

-- Promotions are counted in paid months.
alter table public.job_levels add column promotion_months smallint;
update public.job_levels set promotion_months = promotion_seconds / 259200;
alter table public.job_levels drop column promotion_seconds;
alter table public.job_levels
  add constraint job_levels_promotion_positive check (promotion_months > 0);

alter table public.character_jobs drop constraint character_jobs_worked_non_negative;
-- Hours worked at this level under the old rules become hours towards the first payday.
update public.character_jobs set worked_seconds = least(worked_seconds, 259199);
alter table public.character_jobs rename column worked_seconds to month_seconds;
alter table public.character_jobs
  add column months_at_level smallint not null default 0,
  add constraint character_jobs_month_range check (month_seconds >= 0 and month_seconds < 259200),
  add constraint character_jobs_months_non_negative check (months_at_level >= 0);

-- A payslip is always one month.
alter table public.payslips drop column worked_seconds;

-- take_job: a new career starts at level 1. The hours towards the next payday are kept and are paid
-- at the new salary. Work starts counting when the first job is taken.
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
         months_at_level = 0,
         hired_at = now()
   where j.career_id <> excluded.career_id;

  select j.* into v_job from public.character_jobs j where j.user_id = v_uid;

  return jsonb_build_object(
    'career_id', v_job.career_id,
    'level', v_job.level,
    'month_seconds', v_job.month_seconds,
    'months_at_level', v_job.months_at_level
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
  v_level public.job_levels%rowtype;
  v_now timestamptz;
  v_elapsed bigint;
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

  select l.* into strict v_level
    from public.job_levels l
   where l.career_id = v_job.career_id and l.level = v_job.level;

  if v_job.months_at_level + 1 >= v_level.promotion_months then
    v_new_level := v_job.level + 1;
  end if;

  update public.wallets
     set coins = coins + v_level.net_month_coins
   where user_id = p_user
  returning coins into v_coins_after;
  if not found then
    raise exception 'no_wallet';
  end if;

  update public.character_jobs
     set level = coalesce(v_new_level, level),
         months_at_level = case when v_new_level is null then months_at_level + 1 else 0 end,
         month_seconds = v_total - v_month_seconds,
         last_seen_at = v_job.last_seen_at + make_interval(secs => v_elapsed)
   where user_id = p_user;

  insert into public.payslips (user_id, career_id, level, net_coins, new_level)
  values (p_user, v_job.career_id, v_job.level, v_level.net_month_coins, v_new_level);

  return jsonb_build_object(
    'paid', true,
    'career_id', v_job.career_id,
    'level', v_job.level,
    'net_coins', v_level.net_month_coins,
    'new_level', v_new_level,
    'coins_after', v_coins_after
  );
end;
$$;

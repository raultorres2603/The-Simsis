-- TASK-091: two more needs, Bladder and Hygiene, and a bathtub in the catalog.
--
-- The rows that exist are read as satisfied. needs_save takes the new values with a default, so a game
-- server that still sends three needs goes on working and leaves the others as they are. The price of the
-- bathtub must match packages/game-config (furniture.test.ts fails on drift).

alter table public.character_needs
  add column bladder numeric(6, 2) not null default 100,
  add column hygiene numeric(6, 2) not null default 100,
  add constraint character_needs_bladder_range check (bladder between 0 and 100),
  add constraint character_needs_hygiene_range check (hygiene between 0 and 100);

insert into public.furniture_items (sku, price_coins) values
  ('bathtub', 59900);

-- needs_load: the saved needs of one account, or found = false when none exist yet.
create or replace function public.needs_load(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.character_needs%rowtype;
begin
  if p_user is null then
    raise exception 'missing_user';
  end if;

  select n.* into v_row from public.character_needs n where n.user_id = p_user;
  if not found then
    return jsonb_build_object('found', false);
  end if;

  return jsonb_build_object(
    'found', true,
    'hunger', v_row.hunger,
    'thirst', v_row.thirst,
    'energy', v_row.energy,
    'bladder', v_row.bladder,
    'hygiene', v_row.hygiene,
    'observed_at', v_row.observed_at
  );
end;
$$;

-- needs_save: the one of TASK-055 with two more values. With two overloads a call with five arguments
-- would be ambiguous, so the old one goes.
drop function public.needs_save(uuid, numeric, numeric, numeric, timestamptz);

create function public.needs_save(
  p_user uuid,
  p_hunger numeric,
  p_thirst numeric,
  p_energy numeric,
  p_observed_at timestamptz,
  p_bladder numeric default null,
  p_hygiene numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saved boolean;
begin
  if p_user is null then
    raise exception 'missing_user';
  end if;
  if p_observed_at is null then
    raise exception 'missing_observed_at';
  end if;
  if p_hunger is null or p_thirst is null or p_energy is null
    or 'NaN'::numeric in (p_hunger, p_thirst, p_energy)
    or p_bladder = 'NaN'::numeric or p_hygiene = 'NaN'::numeric then
    raise exception 'invalid_needs';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user) then
    return jsonb_build_object('saved', false, 'reason', 'no_profile');
  end if;

  insert into public.character_needs as n
    (user_id, hunger, thirst, energy, bladder, hygiene, observed_at, updated_at)
  values (
    p_user,
    least(100, greatest(0, p_hunger)),
    least(100, greatest(0, p_thirst)),
    least(100, greatest(0, p_energy)),
    least(100, greatest(0, coalesce(p_bladder, 100))),
    least(100, greatest(0, coalesce(p_hygiene, 100))),
    p_observed_at,
    now()
  )
  on conflict (user_id) do update
     set hunger = excluded.hunger,
         thirst = excluded.thirst,
         energy = excluded.energy,
         -- Not told: as it was.
         bladder = case when p_bladder is null then n.bladder else excluded.bladder end,
         hygiene = case when p_hygiene is null then n.hygiene else excluded.hygiene end,
         observed_at = excluded.observed_at,
         updated_at = now()
   where n.observed_at <= excluded.observed_at
  returning true into v_saved;

  return jsonb_build_object('saved', coalesce(v_saved, false));
end;
$$;

revoke all on function public.needs_save(
  uuid, numeric, numeric, numeric, timestamptz, numeric, numeric
) from public, anon, authenticated;
grant execute on function public.needs_save(
  uuid, numeric, numeric, numeric, timestamptz, numeric, numeric
) to service_role;

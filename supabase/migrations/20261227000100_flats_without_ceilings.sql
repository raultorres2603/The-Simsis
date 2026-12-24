-- TASK-078: a flat has no ceilings of its own to decorate. What is above it is the floor of the
-- neighbour, so the layer and its finishes go. Nothing is paid back: TASK-077 was never deployed.
--
-- The functions are the ones of 20261226000100_home_structure.sql without that layer, and keep their
-- grants. homeStructure.test.ts and homeFinishes.test.ts fail if they differ from the game.

alter table public.homes drop constraint homes_structure_whole;

-- The flat as the landlord leaves it.
create or replace function public.starter_structure()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'wallsX', '................................................................................................................................................................................................................................................................................................................................wwwwwwwwwwwwww..........................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................',
    'wallsZ', '................................................................................................................................................................................................................wwwwwDddd..................................................................................................................................Ddddwwwwwwwwwwwww..........................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................',
    'floor', 'lllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaalllllllllaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    'facesX', 'YYYYYYYYYbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb........................................................................................................................................................................................................................................................................................YYYYYYYYYbbbbb..........................bbbbbbbbbbbbbb..................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................................bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    'facesZ', 'Y.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bY.......Yb.............................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................bb............bb........................b'
  );
$$;

-- Five layers of the right length. What is in them is checked by the room and by home_works_cost.
create or replace function public.is_home_structure(p_structure jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_structure) = 'object'
    and (select count(*) from jsonb_object_keys(p_structure)) = 5
    and coalesce(length(p_structure ->> 'wallsX') = 1000, false)
    and coalesce(length(p_structure ->> 'wallsZ') = 1014, false)
    and coalesce(length(p_structure ->> 'floor') = 1040, false)
    and coalesce(length(p_structure ->> 'facesX') = 1040, false)
    and coalesce(length(p_structure ->> 'facesZ') = 1040, false);
$$;

update public.homes set structure = structure - 'ceiling';

alter table public.homes
  add constraint homes_structure_whole check (public.is_home_structure(structure));

delete from public.home_works where surface = 'ceiling';

-- What it costs to go from one structure to another. Works are never paid back.
-- Error codes (SQLSTATE P0001): unknown_finish
create or replace function public.home_works_cost(p_old jsonb, p_new jsonb)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_unpriced bigint;
begin
  with changed as (
    select l.surface, c.was, c.now
      from (values
        ('work', 'wallsX'), ('work', 'wallsZ'), ('wall', 'facesX'), ('wall', 'facesZ'),
        ('floor', 'floor')
      ) as l (surface, layer)
      cross join lateral unnest(
        string_to_array(p_old ->> l.layer, null),
        string_to_array(p_new ->> l.layer, null)
      ) as c (was, now)
     where c.was is distinct from c.now
  ), needed as (
    -- Edges: pulled down, or built, closing a door included.
    select 'work' as surface,
           case when c.now = '.' then 'demolish' else 'build' end as code,
           count(*) as units
      from changed c
     where c.surface = 'work' and (c.now in ('.', 'w') or c.was = '.')
     group by 2
    union all
    select 'work', 'door', count(*)
      from changed c
     where c.surface = 'work' and c.now = 'D'
    having count(*) > 0
    union all
    -- Finishes, without the white paint a new wall comes with.
    select c.surface, c.now, count(*)
      from changed c
     where c.surface <> 'work'
       and c.now <> '.'
       and not (c.surface = 'wall' and c.was = '.' and c.now = 'a')
     group by c.surface, c.now
  )
  select coalesce(sum(case
           when n.surface = 'work' then p.price_coins::bigint * n.units
           -- Twice the thousandths of a square metre of a cell, rounded to the nearest cent.
           else (p.price_coins::bigint * n.units
                 * case n.surface when 'wall' then 1350 else 125 end + 1000) / 2000
         end), 0),
         count(*) filter (where p.price_coins is null)
    into v_total, v_unpriced
    from needed n
    left join public.home_works p on p.surface = n.surface and p.code = n.code;
  if v_unpriced > 0 then
    raise exception 'unknown_finish';
  end if;
  return v_total;
end;
$$;

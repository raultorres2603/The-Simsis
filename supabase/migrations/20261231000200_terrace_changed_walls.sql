-- TASK-086: 20261231000100 looked only at the furniture, and also moved the landlord's bedroom pieces in
-- homes whose player had changed the walls of that bedroom. There the player decides: they go back.
-- The bedroom is columns 0 to 13 and rows 9 to 25 of HOME_GRID; homeTerrace.test.ts fails on drift.

with moved (sku, x, z, rotation, old_z) as (
  values
    ('bed-single', 0, 15, 0, 13),
    ('nightstand', 0, 13, 1, 11),
    ('table-lamp', 0, 13, 1, 11),
    ('wardrobe', 0, 21, 1, 20)
), changed_walls as (
  select h.user_id
    from public.homes h
   cross join (select public.starter_structure() as walls) s
   where exists (
       select 1 from generate_series(9, 25) as line
        where substr(h.structure ->> 'wallsX', (line - 1) * 40 + 1, 14)
           <> substr(s.walls ->> 'wallsX', (line - 1) * 40 + 1, 14)
     )
      or exists (
       select 1 from generate_series(1, 14) as line
        where substr(h.structure ->> 'wallsZ', (line - 1) * 26 + 10, 17)
           <> substr(s.walls ->> 'wallsZ', (line - 1) * 26 + 10, 17)
     )
), landlords as (
  select i.id, i.user_id, m.old_z
    from public.home_items i
    join changed_walls c on c.user_id = i.user_id
    join moved m on m.sku = i.sku and m.x = i.x and m.z = i.z and m.rotation = i.rotation
   where i.paid_coins is null
), whole as (
  -- As that migration left it: the four pieces, and nothing else but rugs.
  select l.user_id
    from landlords l
   group by l.user_id
  having count(*) = (select count(*) from moved)
     and not exists (
       select 1 from public.home_items o
        where o.user_id = l.user_id
          and o.x between 0 and 8 and o.z between 9 and 25
          and o.sku not in ('rug-small', 'rug-large')
          and o.id not in (select k.id from landlords k where k.user_id = l.user_id)
     )
)
update public.home_items i
   set z = l.old_z
  from landlords l
  join whole w on w.user_id = l.user_id
 where i.id = l.id;

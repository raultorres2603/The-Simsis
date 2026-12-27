-- TASK-086: the terrace of a home can be furnished. Its cells go on to the west of the flat, so their
-- x is negative; column -1 is the wall between both. The range must match TERRACE in homeTerrace.ts,
-- and the furniture STARTER_HOME_ITEMS (furniture.test.ts fails on drift).

alter table public.home_items
  drop constraint home_items_place_range,
  add constraint home_items_place_range check (
    rotation between 0 and 3
    and (
      (x between 0 and 39 and z between 0 and 25)
      or (x between -8 and -2 and z between 2 and 23)
    )
  );

-- What the landlord leaves in a flat: the bed and what is beside it make way for the door to the
-- terrace. It keeps its grants.
create or replace function public.furnish_home(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.home_items (user_id, sku, x, z, rotation)
  select p_user, s.sku, s.x, s.z, s.rotation
    from (values
      ('shower', 0, 0, 0),
      ('toilet', 0, 6, 1),
      ('washbasin', 5, 0, 0),
      ('fridge-white', 9, 0, 0),
      ('kitchen-base', 12, 0, 0),
      ('kitchen-sink', 15, 0, 0),
      ('oven-hob', 18, 0, 0),
      ('kitchen-base', 21, 0, 0),
      ('kitchen-wall-unit', 12, 0, 0),
      ('kitchen-wall-unit', 15, 0, 0),
      ('extractor-hood', 18, 0, 0),
      ('kitchen-wall-unit', 21, 0, 0),
      ('dining-table', 20, 9, 0),
      ('dining-chair', 21, 6, 0),
      ('dining-chair', 21, 14, 2),
      ('bed-single', 0, 15, 0),
      ('nightstand', 0, 13, 1),
      ('table-lamp', 0, 13, 1),
      ('wardrobe', 0, 21, 1),
      ('rug-small', 4, 18, 0),
      ('bookshelf', 26, 0, 0),
      ('tv-unit', 14, 18, 1),
      ('television', 14, 19, 1),
      ('rug-large', 17, 17, 0),
      ('coffee-table', 20, 19, 1),
      ('sofa-grey', 26, 17, 3),
      ('plant', 37, 23, 0),
      ('plant', 37, 13, 0)
    ) as s (sku, x, z, rotation);
$$;

-- The same in the homes from before whose bedroom is as the landlord left it: the four pieces in their
-- place, and nothing else but rugs in that part of the flat. In any other one the player decides, and
-- the editor says what is in the way of the door.
with moved (sku, x, z, rotation, new_z) as (
  values
    ('bed-single', 0, 13, 0, 15),
    ('nightstand', 0, 11, 1, 13),
    ('table-lamp', 0, 11, 1, 13),
    ('wardrobe', 0, 20, 1, 21)
), landlords as (
  select i.id, i.user_id, m.new_z
    from public.home_items i
    join moved m on m.sku = i.sku and m.x = i.x and m.z = i.z and m.rotation = i.rotation
   where i.paid_coins is null
), untouched as (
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
   set z = l.new_z
  from landlords l
  join untouched u on u.user_id = l.user_id
 where i.id = l.id;

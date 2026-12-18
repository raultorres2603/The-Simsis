-- TASK-063: additional MakeHuman items for the existing wardrobe slots.
-- Keep earlier prices and IDs. See the catalog seed parity test in shop.test.ts.

insert into public.shop_items (id, shop_id, slot, price_coins) values
  ('top.ateliernorte.preppy-blouse', 'atelierNorte', 'top', 440),
  ('bottom.kinetik.short-swim-trunks', 'kinetik', 'bottom', 380),
  ('bottom.olastreet.motorcycle-trousers', 'olaStreet', 'bottom', 540),
  ('shoes.stridelab.winter-fur-boots', 'strideLab', 'shoes', 580),
  ('head.olastreet.motorcycle-helmet', 'olaStreet', 'head', 510),
  ('face.olastreet.septum-ring', 'olaStreet', 'face', 240),
  ('ears.ateliernorte.stud-earrings', 'atelierNorte', 'ears', 280),
  ('hands.ateliernorte.classic-wedding-band', 'atelierNorte', 'hands', 460),
  ('hands.olastreet.leather-bracelet', 'olaStreet', 'hands', 300),
  ('hairStyle.barber.messy-bun', 'barber', 'hairStyle', 450),
  ('hairStyle.barber.afro-ponytail', 'barber', 'hairStyle', 460),
  ('hairStyle.barber.low-taper-fade', 'barber', 'hairStyle', 460);

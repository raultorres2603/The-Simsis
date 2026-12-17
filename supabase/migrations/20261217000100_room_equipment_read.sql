-- TASK-060: the game server reads an account's equipment to show it to other players.
--
-- shop_equipment_json already exists (TASK-040) and stays revoked from public, anon and
-- authenticated. This makes the game server's EXECUTE explicit instead of relying on default
-- privileges. No table, column or policy changes.

grant execute on function public.shop_equipment_json(uuid) to service_role;

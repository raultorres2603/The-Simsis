-- Review follow-up (TASK-040): evaluate auth.uid() once per statement, not once per row.
-- Wrapping the call in a scalar subselect lets Postgres run it as an init plan and cache the
-- result (Supabase RLS performance guidance). Same rows are visible; only the plan changes.

drop policy owned_items_select_own on public.owned_items;
create policy owned_items_select_own on public.owned_items
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy purchases_select_own on public.purchases;
create policy purchases_select_own on public.purchases
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy purchase_lines_select_own on public.purchase_lines;
create policy purchase_lines_select_own on public.purchase_lines
for select
to authenticated
using (
  exists (
    select 1
      from public.purchases p
     where p.id = purchase_lines.purchase_id
       and p.user_id = (select auth.uid())
  )
);

drop policy character_equipment_select_own on public.character_equipment;
create policy character_equipment_select_own on public.character_equipment
for select
to authenticated
using ((select auth.uid()) = user_id);

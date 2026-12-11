-- TASK-033: per-account wallet balances.
--
-- Wallets are read-only for the browser. Authenticated users may select only
-- their own row; there is deliberately no insert, update or delete policy and
-- no such grant. Spending and grants arrive later through a server-side
-- SECURITY DEFINER function, never through table writes from the client.
--
-- The SQL defaults are the account starting balances. They must match
-- STARTING_COINS and STARTING_GEMS in packages/game-config/src/gameplay.ts.

create table public.wallets (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  coins bigint not null default 2000,
  gems integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wallets_coins_non_negative check (coins >= 0),
  constraint wallets_gems_non_negative check (gems >= 0)
);

create trigger wallets_set_updated_at
before update on public.wallets
for each row
execute function public.set_updated_at();

-- The profile insert can come from an authenticated client. The trigger runs
-- as its owner so it can seed the row even though authenticated has no wallet
-- INSERT privilege or policy.
create or replace function public.create_wallet_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

revoke all on function public.create_wallet_for_profile() from public, anon, authenticated;

create trigger profiles_create_wallet
after insert on public.profiles
for each row
execute function public.create_wallet_for_profile();

-- Old accounts created before this migration get their starting wallet once.
insert into public.wallets (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

alter table public.wallets enable row level security;

-- Supabase grants new public tables to authenticated with the full default
-- privilege set. Strip it back to the documented read-only contract.
revoke all privileges on table public.wallets from anon;
revoke all privileges on table public.wallets from authenticated;
grant select on table public.wallets to authenticated;

create policy wallets_select_own on public.wallets
for select
to authenticated
using (auth.uid() = user_id);

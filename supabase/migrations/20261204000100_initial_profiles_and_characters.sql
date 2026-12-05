-- Production Supabase migration: player profiles and characters.
--
-- This file is written against the real Supabase auth schema
-- (`auth.users` and `auth.uid()`). It must never be edited to depend on the
-- local-only shim in `supabase/local/`. That shim exists only so the same
-- migration can run against the pinned local Postgres container.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  locale text not null default 'es',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_check check (
    display_name = btrim(display_name)
    and char_length(display_name) between 2 and 20
  ),
  constraint profiles_locale_check check (locale in ('es', 'en'))
);

create table public.characters (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  appearance jsonb not null default
    '{"skinTone":2,"hairStyle":1,"hairColor":1,"topColor":1,"bottomColor":0,"shoeColor":0}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint characters_appearance_object_check check (jsonb_typeof(appearance) = 'object')
);

-- Fixed empty search_path and no dynamic SQL. The trigger only stamps the row.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

create trigger characters_set_updated_at
before update on public.characters
for each row
execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.characters enable row level security;

-- Anonymous clients have no access. Only authenticated users receive table
-- privileges, and RLS limits every row to its owner.
revoke all privileges on table public.profiles from anon;
revoke all privileges on table public.characters from anon;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.characters to authenticated;

create policy profiles_select_own on public.profiles
for select
to authenticated
using (auth.uid() = id);

create policy profiles_insert_own on public.profiles
for insert
to authenticated
with check (auth.uid() = id);

create policy profiles_update_own on public.profiles
for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

create policy characters_select_own on public.characters
for select
to authenticated
using (auth.uid() = user_id);

create policy characters_insert_own on public.characters
for insert
to authenticated
with check (auth.uid() = user_id);

create policy characters_update_own on public.characters
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy characters_delete_own on public.characters
for delete
to authenticated
using (auth.uid() = user_id);

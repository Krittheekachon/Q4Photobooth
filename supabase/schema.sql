-- Flashé Photobooth — Supabase setup
-- Run this once in Supabase Dashboard → SQL Editor.

create table if not exists public.app_state (
  id integer primary key check (id = 1),
  data jsonb not null default '{"rooms":{}}'::jsonb,
  version bigint not null default 0,
  lock_owner text,
  lock_until timestamptz,
  updated_at timestamptz not null default now()
);

-- Existing projects: add the lease-lock columns without losing queue data.
alter table public.app_state add column if not exists lock_owner text;
alter table public.app_state add column if not exists lock_until timestamptz;

insert into public.app_state (id, data, version)
values (1, '{"rooms":{}}'::jsonb, 0)
on conflict (id) do nothing;

-- Only the Vercel server function (service role key) may touch queue data.
-- The browser never talks to Supabase directly in this version.
alter table public.app_state enable row level security;
revoke all on table public.app_state from anon, authenticated;
grant all on table public.app_state to service_role;

create or replace function public.touch_app_state()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists app_state_touch on public.app_state;
create trigger app_state_touch
before update on public.app_state
for each row execute function public.touch_app_state();

-- Optional: keep the whole app state in one row. Do not add anon policies.

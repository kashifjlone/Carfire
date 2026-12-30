-- Migration: 20261230000001_social_connections_and_posts.sql
-- Description: Multi-tenant Facebook Page & Instagram Business OAuth connections and social post logs

create table if not exists public.social_connections (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  provider text not null default 'meta' check (provider in ('meta')),
  status text not null default 'connected' check (status in ('connected', 'expired', 'disconnected')),
  facebook_page_id text not null,
  facebook_page_name text not null,
  facebook_page_picture_url text,
  instagram_account_id text,
  instagram_username text,
  instagram_profile_picture_url text,
  access_token_encrypted text not null,
  token_expires_at timestamptz,
  auto_post_on_publish boolean not null default false,
  auto_post_targets text[] not null default array['facebook']::text[],
  default_hashtags text not null default '#UsedCarsAustralia #DriveAway #CarSales',
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dealership_id, provider)
);

create table if not exists public.social_post_logs (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  platform text not null check (platform in ('facebook', 'instagram')),
  post_type text not null default 'new_arrival' check (post_type in ('new_arrival', 'price_drop', 'just_sold', 'custom')),
  status text not null check (status in ('published', 'failed')),
  external_post_id text,
  permalink_url text,
  caption text not null,
  media_urls text[] not null default '{}'::text[],
  error_message text,
  triggered_by text not null default 'manual' check (triggered_by in ('manual', 'auto_publish')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Enforce strict tenant isolation & zero anon base-table permissions (AGENTS.md Rule 2)
alter table public.social_connections enable row level security;
alter table public.social_connections force row level security;
revoke all on public.social_connections from anon, public;

alter table public.social_post_logs enable row level security;
alter table public.social_post_logs force row level security;
revoke all on public.social_post_logs from anon, public;

-- Staff RLS policies for social_connections
drop policy if exists social_connections_select on public.social_connections;
create policy social_connections_select on public.social_connections
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists social_connections_manage on public.social_connections;
create policy social_connections_manage on public.social_connections
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager']));

-- Staff RLS policies for social_post_logs
drop policy if exists social_post_logs_select on public.social_post_logs;
create policy social_post_logs_select on public.social_post_logs
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists social_post_logs_insert on public.social_post_logs;
create policy social_post_logs_insert on public.social_post_logs
  for insert to authenticated
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

-- Tenant-scoped indexes
create index if not exists social_connections_dealership_provider_idx
  on public.social_connections (dealership_id, provider);

create index if not exists social_post_logs_dealership_created_idx
  on public.social_post_logs (dealership_id, created_at desc);

create index if not exists social_post_logs_dealership_vehicle_idx
  on public.social_post_logs (dealership_id, vehicle_id)
  where vehicle_id is not null;

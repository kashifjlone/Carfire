-- Migration: 20261231000002_whatsapp_cloud_api.sql
-- Description: Multi-Tenant Official WhatsApp Business Cloud API (2-Way In-App CRM Chat)

-- Per-dealership WhatsApp Business Cloud API credentials & connection state
create table if not exists public.whatsapp_connections (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  status text not null default 'connected' check (status in ('connected', 'disconnected', 'error')),
  waba_id text not null,
  phone_number_id text not null,
  display_phone_number text,
  verified_name text,
  quality_rating text,
  access_token_encrypted text not null,
  messaging_enabled boolean not null default true,
  last_inbound_at timestamptz,
  last_outbound_at timestamptz,
  connected_by uuid references auth.users(id) on delete set null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dealership_id)
);

-- Strict multi-tenant isolation & zero anon permissions (AGENTS.md Rule 2)
alter table public.whatsapp_connections enable row level security;
alter table public.whatsapp_connections force row level security;
revoke all on public.whatsapp_connections from anon, public;

drop policy if exists whatsapp_connections_select on public.whatsapp_connections;
create policy whatsapp_connections_select on public.whatsapp_connections
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists whatsapp_connections_manage on public.whatsapp_connections;
create policy whatsapp_connections_manage on public.whatsapp_connections
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager']));

-- Fast unique webhook lookup: resolve incoming WhatsApp phone_number_id -> dealership_id
create unique index if not exists whatsapp_connections_active_phone_number_idx
  on public.whatsapp_connections (phone_number_id)
  where status = 'connected';

-- Extend shared social_conversations table to support WhatsApp Business threads cleanly
alter table public.social_conversations
  add column if not exists phone_number_id text,
  add column if not exists participant_phone text;

alter table public.social_conversations
  drop constraint if exists social_conversations_platform_check;

alter table public.social_conversations
  add constraint social_conversations_platform_check
  check (platform in ('messenger', 'instagram', 'whatsapp'));

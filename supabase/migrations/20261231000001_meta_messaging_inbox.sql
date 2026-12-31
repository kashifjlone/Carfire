-- Migration: 20261231000001_meta_messaging_inbox.sql
-- Description: Phase 3 Multi-Tenant Facebook Messenger & Instagram DMs -> Unified CRM Chat Hub

-- Extend social_connections with Messaging webhook subscription tracking
alter table public.social_connections
  add column if not exists messaging_enabled boolean not null default false,
  add column if not exists messaging_subscribed_at timestamptz,
  add column if not exists messaging_last_received_at timestamptz;

-- Fast webhook lookup: resolve incoming Instagram Business Account ID -> dealership_id
create index if not exists social_connections_active_ig_account_idx
  on public.social_connections (instagram_account_id)
  where status = 'connected' and instagram_account_id is not null;

-- Persistent mapping between external Messenger PSID / Instagram IGSID and internal CRM lead
create table if not exists public.social_conversations (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  platform text not null check (platform in ('messenger', 'instagram')),
  participant_id text not null,
  participant_name text,
  participant_username text,
  facebook_page_id text,
  instagram_account_id text,
  lead_id uuid not null references public.leads(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  last_message_preview text,
  last_inbound_at timestamptz,
  last_message_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dealership_id, platform, participant_id)
);

-- Strict multi-tenant isolation & zero anon permissions (AGENTS.md Rule 2)
alter table public.social_conversations enable row level security;
alter table public.social_conversations force row level security;
revoke all on public.social_conversations from anon, public;

drop policy if exists social_conversations_select on public.social_conversations;
create policy social_conversations_select on public.social_conversations
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists social_conversations_manage on public.social_conversations;
create policy social_conversations_manage on public.social_conversations
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

create index if not exists social_conversations_dealership_lead_idx
  on public.social_conversations (dealership_id, lead_id);

create index if not exists social_conversations_dealership_last_msg_idx
  on public.social_conversations (dealership_id, last_message_at desc);

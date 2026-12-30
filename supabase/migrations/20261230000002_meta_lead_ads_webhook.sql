-- Migration: 20261230000002_meta_lead_ads_webhook.sql
-- Description: Phase 2 Multi-Tenant Facebook & Instagram Lead Ads webhook sync & deduplication logs

-- Extend social_connections with Lead Ads webhook subscription tracking
alter table public.social_connections
  add column if not exists lead_ads_enabled boolean not null default false,
  add column if not exists lead_ads_subscribed_at timestamptz,
  add column if not exists lead_ads_last_received_at timestamptz;

-- Fast webhook lookup: resolve incoming facebook_page_id -> dealership_id
create index if not exists social_connections_active_fb_page_idx
  on public.social_connections (facebook_page_id)
  where status = 'connected';

-- Tenant-isolated Lead Ads ingestion & idempotency audit table
create table if not exists public.meta_lead_ad_events (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  facebook_page_id text not null,
  leadgen_id text not null,
  form_id text,
  form_name text,
  ad_id text,
  ad_name text,
  campaign_name text,
  platform text not null default 'facebook' check (platform in ('facebook', 'instagram')),
  lead_id uuid references public.leads(id) on delete set null,
  buyer_name text,
  buyer_email text,
  buyer_phone text,
  status text not null check (status in ('ingested', 'duplicate', 'failed')),
  error_message text,
  raw_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (dealership_id, leadgen_id)
);

-- Strict tenant isolation & zero anon permissions (AGENTS.md Rule 2)
alter table public.meta_lead_ad_events enable row level security;
alter table public.meta_lead_ad_events force row level security;
revoke all on public.meta_lead_ad_events from anon, public;

drop policy if exists meta_lead_ad_events_select on public.meta_lead_ad_events;
create policy meta_lead_ad_events_select on public.meta_lead_ad_events
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists meta_lead_ad_events_insert on public.meta_lead_ad_events;
create policy meta_lead_ad_events_insert on public.meta_lead_ad_events
  for insert to authenticated
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

create index if not exists meta_lead_ad_events_dealership_created_idx
  on public.meta_lead_ad_events (dealership_id, created_at desc);

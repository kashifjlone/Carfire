-- Migration: 20270101000001_marketing_broadcast_campaigns.sql
-- Description: Multi-Tenant Marketing Broadcast Campaigns (Email/SMS) & Spam Act 2003 Opt-Out Suppression (MKT-06)

-- Persistent per-dealership marketing broadcast campaigns
create table if not exists public.marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  channel text not null check (channel in ('email', 'sms')),
  name text not null,
  subject text,
  body text not null,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  audience_filter jsonb not null default '{}'::jsonb,
  total_recipients integer not null default 0,
  sent_count integer not null default 0,
  skipped_opt_out integer not null default 0,
  failed_count integer not null default 0,
  status text not null default 'sent' check (status in ('draft', 'sending', 'sent', 'partial', 'failed')),
  mode text not null default 'sandbox' check (mode in ('live', 'sandbox')),
  created_by uuid references auth.users(id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists marketing_campaigns_dealer_channel_idx
  on public.marketing_campaigns (dealership_id, channel, created_at desc);

alter table public.marketing_campaigns enable row level security;
alter table public.marketing_campaigns force row level security;
revoke all on public.marketing_campaigns from anon, public;

drop policy if exists marketing_campaigns_select on public.marketing_campaigns;
create policy marketing_campaigns_select on public.marketing_campaigns
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists marketing_campaigns_manage on public.marketing_campaigns;
create policy marketing_campaigns_manage on public.marketing_campaigns
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager']));

-- Persistent Australian Spam Act 2003 opt-out / suppression list (Unsubscribe links, STOP keywords, manual)
create table if not exists public.marketing_unsubscribes (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  channel text not null check (channel in ('email', 'sms')),
  recipient text not null,
  reason text,
  source text not null default 'link' check (source in ('link', 'stop_keyword', 'manual')),
  created_at timestamptz not null default now(),
  unique (dealership_id, channel, recipient)
);

create index if not exists marketing_unsubscribes_dealer_channel_idx
  on public.marketing_unsubscribes (dealership_id, channel, created_at desc);

alter table public.marketing_unsubscribes enable row level security;
alter table public.marketing_unsubscribes force row level security;
revoke all on public.marketing_unsubscribes from anon, public;

drop policy if exists marketing_unsubscribes_select on public.marketing_unsubscribes;
create policy marketing_unsubscribes_select on public.marketing_unsubscribes
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists marketing_unsubscribes_manage on public.marketing_unsubscribes;
create policy marketing_unsubscribes_manage on public.marketing_unsubscribes
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager']));

-- Per-recipient audit log for broadcast campaigns
create table if not exists public.marketing_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  campaign_id uuid not null references public.marketing_campaigns(id) on delete cascade,
  recipient_name text not null,
  recipient_address text not null,
  status text not null check (status in ('sent', 'sandbox', 'skipped_opt_out', 'failed')),
  error text,
  created_at timestamptz not null default now()
);

create index if not exists marketing_campaign_recipients_campaign_idx
  on public.marketing_campaign_recipients (campaign_id, created_at desc);

alter table public.marketing_campaign_recipients enable row level security;
alter table public.marketing_campaign_recipients force row level security;
revoke all on public.marketing_campaign_recipients from anon, public;

drop policy if exists marketing_campaign_recipients_select on public.marketing_campaign_recipients;
create policy marketing_campaign_recipients_select on public.marketing_campaign_recipients
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists marketing_campaign_recipients_manage on public.marketing_campaign_recipients;
create policy marketing_campaign_recipients_manage on public.marketing_campaign_recipients
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager']));

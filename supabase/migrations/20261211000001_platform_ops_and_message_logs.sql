-- Migration: 20261211000001_platform_ops_and_message_logs.sql
-- Description: Persist Super Admin announcements, maintenance mode, inbound /get-quote leads, and tenant-scoped outbound message logs

-- 1. Platform Broadcast Announcements
create table if not exists public.platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  severity text not null default 'info' check (severity in ('info', 'warning')),
  active boolean not null default true,
  created_by text not null,
  created_at timestamptz not null default now()
);

alter table public.platform_announcements enable row level security;
revoke all on public.platform_announcements from anon, public;
create policy platform_announcements_auth_read on public.platform_announcements
  for select to authenticated using (active = true);

-- 2. Platform Key-Value Settings (e.g. maintenance_mode)
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.platform_settings enable row level security;
revoke all on public.platform_settings from anon, public;
create policy platform_settings_auth_read on public.platform_settings
  for select to authenticated using (key = 'maintenance_mode');

-- 3. Inbound Dealer Demo & Quote Requests (/get-quote)
create table if not exists public.platform_quote_leads (
  id uuid primary key default gen_random_uuid(),
  dealership_name text not null,
  contact_name text not null,
  email text not null,
  phone text not null,
  state text not null,
  stock_size text not null,
  notes text not null default '',
  status text not null default 'new' check (status in ('new', 'contacted', 'converted', 'archived')),
  created_at timestamptz not null default now()
);

alter table public.platform_quote_leads enable row level security;
revoke all on public.platform_quote_leads from anon, public;

-- 4. Tenant-Scoped Outbound Message History Logs
create table if not exists public.outbound_message_logs (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  channel text not null check (channel in ('sms', 'whatsapp', 'email')),
  recipient_name text not null,
  recipient_address text not null,
  subject_or_vehicle text not null default '',
  body text not null,
  status text not null default 'sent' check (status in ('sent', 'queued', 'blocked')),
  created_at timestamptz not null default now()
);

create index if not exists idx_outbound_message_logs_dealership_created
  on public.outbound_message_logs (dealership_id, created_at desc);

alter table public.outbound_message_logs enable row level security;
revoke all on public.outbound_message_logs from anon, public;

create policy outbound_message_logs_select on public.outbound_message_logs
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales', 'viewer']));

create policy outbound_message_logs_insert on public.outbound_message_logs
  for insert to authenticated
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

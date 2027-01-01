-- Migration: 20270101000002_meta_data_deletion_requests.sql
-- Description: Meta App Review compliance — per-Meta-user deletion lookup & non-PII deletion audit log

-- Track authorizing Meta user ID (nullable) so Meta's Data Deletion & Deauthorize
-- signed_request callbacks revoke only that exact user's dealership connection(s).
alter table public.social_connections
  add column if not exists meta_user_id text;

create index if not exists social_connections_active_meta_user_idx
  on public.social_connections (meta_user_id)
  where status <> 'disconnected' and meta_user_id is not null;

-- Non-PII audit & confirmation status table for Meta Data Deletion / Deauthorize callbacks.
-- Stores only SHA-256 hash of Meta user_id and an opaque confirmation code (never raw PII or tokens).
create table if not exists public.meta_data_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  confirmation_code text not null unique,
  app_source text not null check (app_source in ('meta_social', 'whatsapp', 'deauthorize')),
  meta_user_hash text not null,
  dealership_id uuid references public.dealerships(id) on delete set null,
  status text not null check (status in ('completed', 'pending', 'no_match')),
  connections_disconnected integer not null default 0,
  requested_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Strict isolation: server-only (service_role) table. ZERO anon or authenticated base-table access.
alter table public.meta_data_deletion_requests enable row level security;
alter table public.meta_data_deletion_requests force row level security;
revoke all on public.meta_data_deletion_requests from anon, public, authenticated;

create index if not exists meta_data_deletion_requests_requested_idx
  on public.meta_data_deletion_requests (requested_at desc);

create index if not exists meta_data_deletion_requests_hash_idx
  on public.meta_data_deletion_requests (meta_user_hash);

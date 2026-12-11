-- Migration: 20261211000002_saas_owner_billing_and_payments.sql
-- Description: SaaS owner negotiated fees, billing cycle, custom vehicle limits, and manual/Stripe SaaS payment ledger

alter table public.dealerships
  add column if not exists negotiated_fee_cents integer check (negotiated_fee_cents is null or negotiated_fee_cents >= 0),
  add column if not exists billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'quarterly', 'annual', 'custom')),
  add column if not exists subscription_ends_at timestamptz,
  add column if not exists custom_max_vehicles integer check (custom_max_vehicles is null or custom_max_vehicles >= 1);

create table if not exists public.saas_payments (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'AUD',
  payment_method text not null default 'bank_transfer' check (payment_method in ('bank_transfer', 'stripe', 'cash', 'other')),
  reference_number text not null default '',
  period_days integer not null default 30 check (period_days >= 1),
  notes text not null default '',
  recorded_by text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_saas_payments_dealership_created
  on public.saas_payments (dealership_id, created_at desc);

alter table public.saas_payments enable row level security;
revoke all on public.saas_payments from anon, public;

create policy saas_payments_dealer_select on public.saas_payments
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin']));

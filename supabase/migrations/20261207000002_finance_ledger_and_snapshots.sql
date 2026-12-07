-- ==============================================================================
-- Migration: Yard Overheads, Holding Deposits + ACL Snapshots & Commissions (ADR-42)
-- ==============================================================================

create table if not exists public.yard_expenses (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  category text not null check (category in ('rent', 'floorplan_interest', 'advertising', 'detailing', 'other')),
  description text not null,
  amount_cents bigint not null check (amount_cents >= 0),
  expense_date date not null default current_date,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.vehicle_deposits (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  stock_number text not null,
  buyer_name text not null,
  buyer_phone text not null,
  amount_cents bigint not null check (amount_cents > 0),
  status text not null default 'held' check (status in ('held', 'applied_to_sale', 'refunded')),
  refund_reason text,
  acl_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.salesperson_commissions (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  stock_number text not null,
  salesperson_name text not null,
  gross_margin_cents bigint not null,
  commission_rate_pct numeric(5,2) not null default 10.00,
  commission_cents bigint not null check (commission_cents >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid')),
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.yard_expenses enable row level security;
alter table public.vehicle_deposits enable row level security;
alter table public.salesperson_commissions enable row level security;

revoke all on public.yard_expenses from anon, public;
revoke all on public.vehicle_deposits from anon, public;
revoke all on public.salesperson_commissions from anon, public;

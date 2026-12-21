-- ==============================================================================
-- Migration: Deals, Quotes & Settled Sales Tax Invoices (Multi-Tenant + RLS)
-- Supports Formal Quotes, Holding Deposits (Under Offer), and Settled Tax Invoices
-- with ATO Margin Scheme (Div 75) & Full Taxable GST snapshots.
-- ==============================================================================

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  lead_id uuid references public.leads(id) on delete set null,
  salesperson_user_id uuid,
  deal_number text not null,
  status text not null default 'quote' check (status in ('quote', 'deposit_taken', 'settled', 'cancelled')),

  -- Buyer snapshot (immutable record for tax invoices)
  buyer_name text not null,
  buyer_email text not null default '',
  buyer_phone text not null default '',
  buyer_address text not null default '',

  -- Vehicle snapshot
  vehicle_stock_number text not null,
  vin text not null,
  year smallint not null,
  make text not null,
  model text not null,
  branch_name text not null default 'Main Showroom',

  -- Pricing, Negotiation & ATO GST Financials (cents)
  advertised_price_cents bigint not null check (advertised_price_cents > 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  total_price_cents bigint not null check (total_price_cents > 0),
  trade_in_allowance_cents bigint not null default 0 check (trade_in_allowance_cents >= 0),
  deposit_applied_cents bigint not null default 0 check (deposit_applied_cents >= 0),
  purchase_cost_cents bigint not null default 0 check (purchase_cost_cents >= 0),
  gst_scheme text not null default 'margin_scheme' check (gst_scheme in ('margin_scheme', 'full_taxable')),
  gst_payable_cents bigint not null default 0,
  gross_margin_cents bigint not null default 0,
  net_dealer_revenue_cents bigint not null default 0,

  payment_method text not null default 'EFT / Bank Transfer',
  discount_approved_by text,
  notes text,
  sale_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (dealership_id, deal_number)
);

create index if not exists idx_deals_dealership_status
  on public.deals (dealership_id, status, sale_date desc);

create index if not exists idx_deals_deal_number
  on public.deals (deal_number);

alter table public.deals enable row level security;
alter table public.deals force row level security;

revoke all on public.deals from anon, public;

drop policy if exists deals_select on public.deals;
create policy deals_select on public.deals for select to authenticated
  using (
    private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales'])
    and (branch_id is null or private.can_access_branch(dealership_id, branch_id))
  );

drop policy if exists deals_insert on public.deals;
create policy deals_insert on public.deals for insert to authenticated
  with check (
    private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales'])
    and (branch_id is null or private.can_access_branch(dealership_id, branch_id))
  );

drop policy if exists deals_update on public.deals;
create policy deals_update on public.deals for update to authenticated
  using (
    private.has_role(dealership_id, array['owner', 'admin', 'manager'])
    and (branch_id is null or private.can_access_branch(dealership_id, branch_id))
  )
  with check (
    private.has_role(dealership_id, array['owner', 'admin', 'manager'])
    and (branch_id is null or private.can_access_branch(dealership_id, branch_id))
  );

drop policy if exists deals_delete on public.deals;
create policy deals_delete on public.deals for delete to authenticated
  using (
    private.has_role(dealership_id, array['owner', 'admin'])
    and (branch_id is null or private.can_access_branch(dealership_id, branch_id))
  );

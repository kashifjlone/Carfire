-- Migration: 20261225000001_customers_contacts_rls_and_indexes.sql
-- Description: Staff RLS policies and tenant-scoped lookup indexes for CRM Contacts (`public.customers`)

-- Ensure RLS and zero anon grants remain strictly enforced
alter table public.customers enable row level security;
alter table public.customers force row level security;
revoke all on public.customers from anon, public;

-- Staff RLS policies (mirrors leads_select / leads_manage)
drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists customers_manage on public.customers;
create policy customers_manage on public.customers
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

-- Fast tenant-scoped contact deduplication & directory listing indexes
create index if not exists customers_dealership_email_lower_idx
  on public.customers (dealership_id, lower(email))
  where email is not null;

create index if not exists customers_dealership_phone_idx
  on public.customers (dealership_id, phone)
  where phone is not null;

create index if not exists customers_dealership_updated_idx
  on public.customers (dealership_id, updated_at desc);

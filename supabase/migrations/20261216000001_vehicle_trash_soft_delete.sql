-- Add soft-delete columns for Inventory Trash Box
alter table public.vehicles
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_reason text;

create index if not exists vehicles_dealership_deleted_at_idx
  on public.vehicles (dealership_id, deleted_at);

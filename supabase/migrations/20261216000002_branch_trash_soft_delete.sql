-- Add soft-delete columns for Branch Trash Box
alter table public.branches
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_reason text;

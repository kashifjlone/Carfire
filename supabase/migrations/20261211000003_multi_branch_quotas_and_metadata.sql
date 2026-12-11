-- Migration: 20261211000003_multi_branch_quotas_and_metadata.sql
-- Description: Add branch metadata (suburb, postcode, licence_number, is_active) and Super Admin custom_max_branches override

alter table public.dealerships
  add column if not exists custom_max_branches integer check (custom_max_branches is null or custom_max_branches >= 1);

alter table public.branches
  add column if not exists suburb text not null default '',
  add column if not exists postcode text not null default '',
  add column if not exists licence_number text not null default '',
  add column if not exists is_active boolean not null default true;

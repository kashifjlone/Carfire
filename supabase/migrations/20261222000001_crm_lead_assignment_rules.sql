-- ==============================================================================
-- Migration: CRM Automatic Lead Assignment Rules (Multi-Tenant + Strict RLS)
-- Supports specific salesperson assignment and fair Round-Robin rotation by
-- lead source, vehicle condition, and branch.
-- ==============================================================================

create table if not exists public.lead_assignment_rules (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  priority integer not null default 100,

  -- Optional match filters (NULL = match any)
  match_source text check (
    match_source is null or match_source in (
      'website_enquiry',
      'test_drive_booking',
      'online_offer',
      'trade_in',
      'walk_in',
      'phone_call'
    )
  ),
  match_vehicle_condition text check (
    match_vehicle_condition is null or match_vehicle_condition in ('new', 'used')
  ),
  match_branch_id uuid references public.branches(id) on delete set null,

  -- Assignment strategy
  assignment_mode text not null default 'specific_user' check (
    assignment_mode in ('specific_user', 'round_robin')
  ),
  assignee_user_id uuid,
  assignee_name text,
  round_robin_user_ids uuid[] not null default '{}',
  last_assigned_index integer not null default -1,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lead_assignment_rules_dealership_priority
  on public.lead_assignment_rules (dealership_id, is_active, priority asc, created_at asc);

alter table public.lead_assignment_rules enable row level security;
alter table public.lead_assignment_rules force row level security;

revoke all on public.lead_assignment_rules from anon, public;

drop policy if exists lead_assignment_rules_select on public.lead_assignment_rules;
create policy lead_assignment_rules_select on public.lead_assignment_rules
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists lead_assignment_rules_manage on public.lead_assignment_rules;
create policy lead_assignment_rules_manage on public.lead_assignment_rules
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager']));

-- ==============================================================================
-- Migration: CRM Teams + Stage-Based Routing + Least-Loaded Strategy
-- Allows dealerships to group staff into named CRM Teams (e.g. Online BDC,
-- Test Drive Desk, Negotiation Closers) and route leads by source, stage,
-- stock condition, and strategy (Round-Robin, Least-Loaded, Specific Member).
-- ==============================================================================

create table if not exists public.crm_teams (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  name text not null,
  description text,
  color text not null default 'blue' check (
    color in ('blue', 'emerald', 'amber', 'purple', 'indigo', 'rose')
  ),
  member_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_crm_teams_dealership
  on public.crm_teams (dealership_id, created_at asc);

alter table public.crm_teams enable row level security;
alter table public.crm_teams force row level security;

revoke all on public.crm_teams from anon, public;

drop policy if exists crm_teams_select on public.crm_teams;
create policy crm_teams_select on public.crm_teams
  for select to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager', 'sales']));

drop policy if exists crm_teams_manage on public.crm_teams;
create policy crm_teams_manage on public.crm_teams
  for all to authenticated
  using (private.has_role(dealership_id, array['owner', 'admin', 'manager']))
  with check (private.has_role(dealership_id, array['owner', 'admin', 'manager']));

-- Extend lead_assignment_rules with stage matching, team targeting, and least_loaded strategy
alter table public.lead_assignment_rules
  add column if not exists match_stage text check (
    match_stage is null or match_stage in (
      'new',
      'contacted',
      'test_drive_booked',
      'negotiating',
      'won',
      'lost'
    )
  );

alter table public.lead_assignment_rules
  add column if not exists team_id uuid references public.crm_teams(id) on delete set null;

alter table public.lead_assignment_rules
  drop constraint if exists lead_assignment_rules_assignment_mode_check;

alter table public.lead_assignment_rules
  add constraint lead_assignment_rules_assignment_mode_check
  check (assignment_mode in ('specific_user', 'round_robin', 'least_loaded'));

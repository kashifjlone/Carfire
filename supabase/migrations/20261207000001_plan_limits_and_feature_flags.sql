-- ==============================================================================
-- Migration: Plan Limits & Per-Tenant Feature Flags (ADR-39)
-- ==============================================================================

alter table public.dealerships
  add column if not exists plan_id text not null default 'plan_starter'
    check (plan_id in ('plan_starter', 'plan_growth', 'plan_scale')),
  add column if not exists trial_ends_at timestamptz default (now() + interval '14 days'),
  add column if not exists feature_flags jsonb not null default '{}'::jsonb;

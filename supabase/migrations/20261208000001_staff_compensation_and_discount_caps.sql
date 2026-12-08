-- Migration: 20261208000001_staff_compensation_and_discount_caps.sql
-- Description: Add per-staff discount caps, commission rate (bps), and monthly base salary to memberships

alter table public.memberships
  add column if not exists max_discount_cents integer not null default 0 check (max_discount_cents >= 0),
  add column if not exists max_discount_pct numeric(5,2) not null default 0 check (max_discount_pct >= 0 and max_discount_pct <= 100),
  add column if not exists commission_rate_bps integer not null default 0 check (commission_rate_bps >= 0 and commission_rate_bps <= 10000),
  add column if not exists monthly_salary_cents integer not null default 0 check (monthly_salary_cents >= 0);

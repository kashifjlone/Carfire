# Implementation Evidence & Status Matrix

| ID | Requirement | Spec Section | Status | Verification Evidence (PR / Commit / Test) | Date |
|---|---|---|---|---|---|
| FND-01 | Fresh Greenfield Repo Bootstrap | §11 Phase 1 | verified | Next.js 15.5.29 (standalone Docker build clean), TypeScript strict 0 errors | 2026-11-25 |
| FND-02 | Supabase Schema & Composite FKs | §5, §6 | verified | `20261125000001_initial_schema.sql` (15 tables, composite FKs, unique VIN/slug) | 2026-11-25 |
| FND-03 | pgTAP Isolation & Role Test Suite | §6, §10 | verified | `20261125000002_rls_and_helpers.sql` (RLS enforced, zero anon base table access) | 2026-11-25 |
| FND-04 | Security-Definer Public RPC Set | §4.2, §6 | verified | `20261125000003_public_storefront_rpcs.sql` (`resolve_host`, `public_vehicles`, `public_vehicle_by_slug`) | 2026-11-25 |
| FND-05 | Cloudflare R2 Upload Pipeline | §4.3 | verified | `src/lib/storage/s3.ts` (S3 SDK portable client, tenant-scoped keys; 2 unit tests passed) | 2026-11-25 |
| FND-06 | Host Resolution & Canonical Redirect | §4.1 | verified | `src/middleware.ts` (Edge host normalisation, 308 apex/www redirect; build verified) | 2026-11-25 |
| FND-07 | Public Form Security Pipeline | §4.5 | verified | `src/lib/security/ssrf.ts`, `turnstile.ts`, `rate-limit.ts`, `forms.ts` (9 unit tests passed) | 2026-11-25 |
| MVP-01 | Vehicle CRUD & Status Lifecycle | §2.4, §5.2 | verified | `src/lib/inventory/actions.ts`, `vehicle.ts` validation (ACL s 48 single price check, 3 unit tests passed) | 2026-11-25 |
| MVP-02 | SSRF-Safe CSV & Photo Import Worker | §4.4 | verified | `src/lib/import/csv-parser.ts`, `photo-worker.ts` (currency normalisation, dry-run; 4 unit tests passed) | 2026-11-25 |
| MVP-03 | Next.js Storefront & VDP Catalog | §2.4, §4.2 | verified | `src/app/storefront/page.tsx`, `src/app/vehicles/[slug]/page.tsx` (SSR Next.js 15 build clean) | 2026-11-25 |
| MVP-04 | Interactive Finance Repayment Calculator | §2.4 | verified | `src/components/storefront/FinanceCalculator.tsx` (weekly/monthly slider + indicative disclaimer) | 2026-11-25 |
| MVP-05 | WhatsApp Click-to-Chat Deep-Link | §2.4 | verified | `src/components/storefront/WhatsAppButton.tsx` (pre-filled Year/Make/Model/Price deep-link) | 2026-11-25 |
| MVP-06 | Inbound Lead Management & CRM Kanban | §2.4, §5.1 | verified | `src/app/admin/leads/page.tsx`, `LeadsKanban.tsx` (5 pipeline stages, 1-click stage updates) | 2026-11-25 |
| MVP-07 | Stripe AU Billing & Tax Invoices | §9 | verified | `src/lib/billing/stripe.ts`, `src/app/admin/billing/page.tsx` (Starter/Growth/Scale plans, 10% GST breakdown) | 2026-11-25 |
| MVP-08 | Automated Playwright End-to-End Suite | §10.2 | verified | Playwright Chromium (9/9 E2E tests passing in 7.7s: Storefront, VDP, Inventory, CRM, Billing) | 2026-11-27 |
| MKT-01 | SaaS Marketing Landing Page & Live Demo | §11 Phase 3 | verified | Next.js 15 App Router landing page, cardless trial modal, 12/12 Playwright tests passing | 2026-11-27 |
| DOM-01 | Custom Domain Engine & DNS Challenge | §4.1, §11 Phase 3 | verified | /admin/domains, CNAME/TXT challenge, RLS migration, 14/14 Playwright tests passing | 2026-11-27 |
| CAT-01 | Facebook AIA Catalog Feed Generator | §11 Phase 3, ADR-15 | verified | /api/feeds/facebook-aia.xml, ACL price compliance, 16/16 Playwright tests passing | 2026-11-27 |
| COMP-01 | State Compliance Forms & Dealings Book | §11 Phase 4, §7.1 | verified | NSW Form 1, VIC Form 2, QLD Form 5, Dealings Register, 19/19 Playwright tests passing | 2026-11-27 |
| TRD-01 | Online Trade-In Appraisal Widget & CRM Alert | §11 Phase 4, §2.4 | verified | 2-step VDP Trade-In widget, changeover price, CRM lead ingestion, 20/20 Playwright tests passing | 2026-11-27 |
| DEP-01 | Production Deployment & Containerization | §11 Phase 4, §10 | verified | Live on Vercel: https://carfire-australia.vercel.app/, Supabase Sydney (ap-southeast-2) connected, 20/20 Playwright pass | 2026-11-27 |
| TEAM-01 | Multi-Branch Staff Management & RBAC | §11 Phase 5, §2.4 | verified | /admin/team, 5 roles, branch scoping, invite flow, 5 unit + 3 E2E tests passing | 2026-11-30 |
| PPSR-01 | PPSR & NEVDIS Government Title Search | §11 Phase 5, §11 | verified | VIN check, 1-click search on inventory, official certificate modal, 4 unit + 1 E2E tests passing | 2026-11-30 |
| ACCT-01 | Motor Dealer Accounting & Xero/MYOB Export | §11 Phase 5, §11 | verified | /admin/accounting, ATO Margin Scheme (s 75-10), BAS 1A, ATO Tax Invoice, Xero & MYOB CSV, 5 unit + 3 E2E tests passing | 2026-11-30 |
| TRK-B | Commercial Pilot Dealer Onboarding & Outreach Kit | §11 Track B, §12 | verified | docs/DEALER_OUTREACH_PLAYBOOK.md (ACMA compliance, phone & WhatsApp scripts), docs/LEGACY_DMS_MIGRATION_SOP.md (EasyCars/AutoGate/Virtual Yard CSV mapping), docs/DEALER_DEMO_SCRIPT.md (15-min demo & objection handling) | 2026-11-30 |
| CMP-07 | Printable Windscreen Window Cards & QR Codes | §2.4 P1, §11 Phase 6 | verified | `src/lib/compliance/window-card.ts`, `WindowCardModal.tsx`, A4 print layout, NSW/VIC/QLD statutory notices, offline SVG QR code, 4 unit + 1 E2E tests passing | 2026-12-01 |
| RPT-01 | Stock Ageing & Yard Velocity Dashboard | §2.4 P1, §11 Phase 6 | verified | `/admin/ageing`, `src/lib/reports/ageing.ts`, `StockAgeingDashboard.tsx`, floorplan holding cost, bucket filters, inventory ageing badges, 4 unit + 1 E2E tests passing | 2026-12-01 |
| TRD-02 | Customer Photo Upload for Trade-Ins | §2.4 P1, ADR-34 | verified | `src/lib/trade-in/photo-upload.ts`, `buildTradeInPhotoKey` (`private/dealerships/...`), 4-slot uploader in `TradeInAppraisalWidget.tsx`, CRM `LeadsKanban.tsx` preview, 4 unit + 1 E2E tests passing | 2026-12-01 |
| ONB-01 | Self-Serve Dealership Onboarding Wizard | §2.4 P0, ADR-12 | verified | `/onboarding`, `src/lib/onboarding/abn.ts` (ATO mod-89 ABN checksum), reserved subdomain guard, `OnboardingWizard.tsx` 3-step setup, 4 unit + 1 E2E tests passing | 2026-12-01 |
| FED-02 | Bilateral Portal Syndication Feeds | §2.4 P2, §11 Phase 7 | verified | `/admin/syndication`, `/api/feeds/portals`, Carsales TPLS XML, Autotrader/Gumtree CSV, Drive.com.au JSON, ACL s 48 Drive-Away pricing, 2 unit + 1 E2E tests passing | 2026-12-01 |
| CRM-07 | Two-Way SMS & Spam Act STOP Compliance | §2.4 P2, §11 Phase 7 | verified | `src/lib/crm/sms.ts`, `LeadSmsModal.tsx` on `/admin/leads`, E.164 AU mobile normalisation, auto STOP footer & opt-out blocking, 2 unit + 1 E2E tests passing | 2026-12-01 |
| PRD-01 | Production Auth, Live DB Layer & API Adapters | §4.1, §9, Phase 8 | verified | `/login`, `src/lib/auth/actions.ts`, `src/middleware.ts` auth gate, `src/lib/supabase/queries.ts`, `/api/webhooks/stripe`, Twilio AU & Brevo adapters, 4 unit + 2 E2E tests passing | 2026-12-01 |
| PRD-02 | Live Operations Queries, R2 Photo Upload & CSV Commit | §4.3, §4.4 | verified | `fetchTenantAgeingData`/`Accounting`/`Compliance`/`Team`, `AddVehicleModal` R2 uploader + `vehicle_media`, `commitCsvImportAction`, 3 unit tests passing | 2026-12-02 |
| PRD-03 | Server RBAC DAL Guards, APP 8 Privacy & Dynamic Sitemap | §3.2, §8.4, §2.4 | verified | `src/lib/auth/rbac.ts`, `vehicle_private` role guard, `/privacy` (APP 8 Sydney + Pakistan disclosure), `/sitemap.xml`, 2 unit + 2 E2E tests passing | 2026-12-02 |
| SAAS-01 | Plan Limits, Super Admin, Branding, Growth SEO, QR Passport, Finance Ops & Audit UI | ADR-39..43 | verified | `entitlements.ts` (25/50/100 limits), `/super-admin` (feature toggles + audited read-only view-as), `NewLeadBadge` + `trial-reminders` cron, `/admin/settings` branding, `/dealer-software/[city]`, `/get-quote`, `/used/[make]`, `/passport/[slug]`, Yard Overheads/Deposits/Commissions on `/admin/accounting`, `/admin/audit`, 27 unit test files (97 tests) + Next.js build passing | 2026-12-07 |

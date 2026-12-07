# Future Notes & Strategic Backlog
**Project:** Carfire Australia (Multi-Tenant Used-Car Dealership SaaS)  
**Last Updated:** 7 December 2026

---

## 📌 PPSR Search Monetization & Dealer Payment Model

### 1. Context & Background
* **Current Status:** In the MVP and Phase 5 pilot phase, PPSR & NEVDIS government registry title checks are integrated as 1-click searches bundled inside the dealer cockpit.
* **Government Cost Structure:** The Australian Financial Security Authority (AFSA) charges a statutory search fee (~$2.00 AUD per search) when querying the PPSR B2B Gateway.
* **Objective:** As dealer vehicle volume scales beyond the initial 5 pilot yards, offering unlimited PPSR searches under a flat $199/month SaaS fee could expose the platform to cost leakages if a high-volume dealer runs hundreds of searches per month.

---

### 2. Action Item: Future Discussion on Payment / Pricing Model
* **Decision Required:** Re-discuss and finalize the payment and cost-recovery strategy for PPSR searches with dealers before transitioning from pilot to full commercial launch.

---

### 3. Proposed Models for Review
During the upcoming strategy review, evaluate the following monetization options:

1. **Option A: Usage-Based / Pay-As-You-Go Billing (Stripe Metered)**
   * Dealer is billed exact statutory cost ($2.00 AUD) or with a small convenience margin ($2.50 AUD) per search.
   * Auto-billed to dealer's payment method on file via Stripe Metered Billing at the end of each billing cycle.

2. **Option B: Plan-Based Monthly Search Quotas**
   * **Starter Plan ($199/mo):** 20 included PPSR searches/month.
   * **Growth Plan ($349/mo):** 60 included PPSR searches/month.
   * **Scale Plan ($599/mo):** 150 included PPSR searches/month.
   * Additional searches billed at $2.20 AUD each.

3. **Option C: Bring-Your-Own-Key (BYOK / Direct AFSA Account)**
   * Dealerships connect their own AFSA B2B customer account and API credentials in `/admin/settings`.
   * Government fee is billed directly to the dealer by AFSA; Carfire charges zero search markup.

4. **Option D: Unlimited PPSR Add-on**
   * Fixed monthly add-on (e.g. +$49/month) for unlimited fair-use searches per yard.

---

### 4. Review Trigger
* Revisit this discussion after gathering usage data from the first 5 pilot dealerships in Sydney / Melbourne.

---

## 📌 Track B: Business, Legal & Commercial Pilot Launch

### 1. Current Status
* **Technical Platform (Track C):** Phases 1–7, Live Deployment, and Self-Serve Onboarding (`ONB-01`) are complete.
* **Commercial Kit:** Outreach Playbook (`docs/DEALER_OUTREACH_PLAYBOOK.md`), Legacy DMS Migration SOP (`docs/LEGACY_DMS_MIGRATION_SOP.md`), and 15-Minute Demo Script (`docs/DEALER_DEMO_SCRIPT.md`) are ready.

### 2. Action Items (To Discuss & Execute Later)
1. **Australian Entity & Domain Setup:**
   * Confirm Australian Pty Ltd structure / ABN with resident director (Co-founder).
   * Register `.com.au` auDA domain (e.g. `carfire.com.au`) using Australian ABN.
   * Set up Stripe Australia account (AUD payouts + 10% GST tax invoices).
2. **Pilot Dealer Recruitment (3–5 Design Partners):**
   * Use ACMA-compliant calling windows and WhatsApp templates (`docs/DEALER_OUTREACH_PLAYBOOK.md`) to contact independent NSW / VIC / QLD used-car yards.
   * Run 15-minute live demos on `https://carfire-australia.vercel.app/` and onboard 3–5 yards onto 14-day cardless free trials with assisted CSV stock migration.

---

## 📌 Paid External APIs (Stripe AU Live & Twilio AU SMS)

### 1. Trigger for Activation
* **Decision:** Do **not** purchase or wire **Stripe Australia Live** or **Twilio AU (`+61`) SMS** keys yet. Activate them only when the **first paying dealer** converts from the 14-day cardless trial.
* **Code Readiness:** Both adapters (`src/lib/billing/stripe-adapter.ts`, `/api/webhooks/stripe`, and `src/lib/crm/sms-actions.ts`) are already built and running in safe sandbox mode.

### 2. Keys to Add Later (Vercel Environment Variables)
1. **Stripe Australia (Live Mode — AUD + 10% GST):**
   * `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
   * `STRIPE_SECRET_KEY`
   * `STRIPE_WEBHOOK_SECRET` (point Stripe webhook to `https://<domain>/api/webhooks/stripe`)
2. **Twilio Australia (Two-Way SMS + Spam Act STOP):**
   * `TWILIO_ACCOUNT_SID`
   * `TWILIO_AUTH_TOKEN`
   * `TWILIO_FROM_NUMBER` (Australian `+61` mobile/sender number)
3. **Production Admin Auth Enforcement:**
   * Set `ENFORCE_ADMIN_AUTH=true` in Vercel when switching from public demo mode to private per-dealer logins.
4. **Already Configured in `.env.local` (Sync to Vercel When Ready for Full Prod):**
   * **Cloudflare Turnstile (Bot Protection):** `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`
   * **Upstash Redis (Distributed Rate Limiting):** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `RATE_LIMIT_HMAC_SECRET`
   * **Brevo (Transactional Email):** `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`
   * *(Note: Keep actual secret values in `.env.local` / Vercel Dashboard only — never commit raw keys to git.)*



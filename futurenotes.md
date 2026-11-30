# Future Notes & Strategic Backlog
**Project:** Carfire Australia (Multi-Tenant Used-Car Dealership SaaS)  
**Last Updated:** 30 November 2026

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

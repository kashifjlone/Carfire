# Meta App Review & External Dealers Launch Kit (`Carfire` & `Carfire WA`)

This kit gives you everything needed to pass **Meta Business Verification**, **Meta App Review (Advanced Access)**, switch **both** Meta apps from **Development** to **Live Mode**, and onboard **external paying dealerships** on `carfire.co.uk`.

> **Security Note:** Never paste real Meta App Secrets, System User tokens, or reviewer passwords into git or public docs. Store credentials only in Vercel / OCI environment variables and Meta's private App Review form.

---

## 1. Your Live Meta Assets Overview

| Asset | ID | Purpose | Current State |
|---|---|---|---|
| **Meta Business Portfolio** | `1593614825873184` (`Carfire`) | Owns both apps, System Users & Business Verification | Created |
| **App 1: `Carfire`** | `2390015508455539` | Facebook Login, Pages Publishing, Instagram Carousel, Lead Ads, Messenger & IG DMs | Unpublished (Dev Mode) |
| **App 2: `Carfire WA`** | `1202931285600678` | Official WhatsApp Business Cloud API (2-Way In-App Chat) | Unpublished (Dev Mode) |

> **Important Webhook Notice:** Meta blocks live production webhooks for unpublished apps (even for admins/developers). Both apps must have Basic Settings filled, Business Verification passed, required permissions approved, and **App Mode toggled to `Live`** before external paying dealers receive live events.

---

## 2. Basic Settings Checklist (Paste Into BOTH Apps)

Open **Meta Developers → App → App settings → Basic** for **both** `Carfire` and `Carfire WA`:

| Field | Exact Value to Enter |
|---|---|
| **App Domains** | `carfire.co.uk` |
| **Privacy Policy URL** | `https://carfire.co.uk/privacy` |
| **Terms of Service URL** | `https://carfire.co.uk/terms` |
| **User Data Deletion** | Select **`Data deletion callback URL`** → `https://carfire.co.uk/api/webhooks/meta/data-deletion` |
| **User Data Deletion Status Page** *(reference)* | `https://carfire.co.uk/data-deletion` |
| **Deauthorize Callback URL** *(Facebook Login → Settings)* | `https://carfire.co.uk/api/webhooks/meta/deauthorize` |
| **App Icon** | Upload a clean **1024 × 1024 PNG** logo (no rounded corners / alpha glitches) |
| **Category** | `Business and pages` |
| **Contact Email** | Your monitored Carfire business email |

### Additional URLs Required on App 1 (`Carfire` — Facebook Login for Business)

- **Valid OAuth Redirect URIs:**
  `https://carfire.co.uk/api/admin/social/meta/callback`
  *(Add any custom white-label domain later only if you intentionally run OAuth from that domain.)*
- **Webhooks → Page:**
  Callback URL: `https://carfire.co.uk/api/webhooks/meta`
  Subscribed fields: `leadgen`, `messages`, `messaging_postbacks`
- **Webhooks → Instagram:**
  Callback URL: `https://carfire.co.uk/api/webhooks/meta`
  Subscribed field: `messages`

### Additional URLs Required on App 2 (`Carfire WA`)

- **Webhooks → WhatsApp Business Account:**
  Callback URL: `https://carfire.co.uk/api/webhooks/meta`
  Subscribed field: `messages` (`v27.0`)
- **Verify `META_WHATSAPP_APP_SECRET`** is set in Vercel / OCI alongside `META_APP_SECRET` so HMAC-SHA256 verification works cleanly for both apps on `/api/webhooks/meta`, `/api/webhooks/meta/data-deletion`, and `/api/webhooks/meta/deauthorize`.

### Quick Endpoint Health Check (After Deploying)

Visit these 3 URLs in your browser — each should return JSON `{ "ok": true, ... }` with `"configured": true`:
- `https://carfire.co.uk/api/webhooks/meta`
- `https://carfire.co.uk/api/webhooks/meta/data-deletion`
- `https://carfire.co.uk/api/webhooks/meta/deauthorize`

---

## 3. Meta Business Verification Checklist (Mandatory Before External Dealers)

Go to **Meta Business Settings → Security Centre → Business verification → Start verification** for Business Portfolio `Carfire` (`1593614825873184`):

1. **Legal Business Details** must match your registration document character-for-character (Legal name, registered street address, business phone number, website `https://carfire.co.uk`).
2. **Prepare 1–2 Official Documents** (PDF/JPG, clear & uncropped):
   - Australian ABN Lookup / ASIC Certificate of Registration (or UK/local equivalent matching your registered entity name).
   - Recent utility bill, bank statement, or business phone bill showing the exact business name + address (if Meta requests proof of address).
3. **Domain Verification** (optional but speeds up review):
   - Business Settings → **Brand safety & suitability → Domains** → Add `carfire.co.uk` → Verify via DNS `TXT` record.
4. **Match Website Footer & Legal Pages:**
   - Ensure `https://carfire.co.uk/privacy`, `https://carfire.co.uk/terms`, and `https://carfire.co.uk/data-deletion` load publicly with HTTPS and zero login wall.

Typical review time: **1–5 business days**.

---

## 4. One-Time Production SQL Migration

Before submitting App Review, run this migration in **Supabase → SQL Editor** (so Meta's `user_id` is saved during OAuth and Data Deletion status codes persist durably):

- `supabase/migrations/20270101000002_meta_data_deletion_requests.sql`
- *(Also confirm `20270101000001_marketing_broadcast_campaigns.sql` from `MKT-06` is already applied.)*

---

## 5. Copy-Paste Permission Justifications (App Review Form)

### App 1: `Carfire` (`2390015508455539`)

Submit **only** the permissions our OAuth flow requests in `src/lib/social/meta-graph.ts`:

#### `pages_show_list`
> **Justification:** Carfire is a multi-tenant dealership management SaaS platform. When a dealership owner or manager clicks "Connect Facebook & Instagram" inside `/admin/marketing/social`, we call `GET /me/accounts` to list the Facebook Pages they manage so they can select which specific dealership Page to link to their tenant account.

#### `pages_read_engagement`
> **Justification:** Required alongside `pages_manage_posts` and `pages_manage_metadata` to confirm connected Page metadata, verify publishing status, and read basic post/engagement identifiers returned by the Meta Graph API for posts published from the dealership's Carfire inventory dashboard.

#### `pages_manage_posts`
> **Justification:** Dealership staff use Carfire's one-click composer (or optional auto-publish on vehicle activation) inside `/admin/marketing/social` and Inventory to publish vehicle arrival, price-drop, and just-sold single/multi-photo listings with Drive-Away pricing directly to their own connected Facebook Page feed.

#### `pages_manage_metadata`
> **Justification:** When a dealer toggles Lead Ads Sync or Unified Social Inbox ON in `/admin/marketing/social`, Carfire calls `POST /{page-id}/subscribed_apps` to subscribe only that dealer's connected Facebook Page to `leadgen`, `messages`, and `messaging_postbacks` webhook events so enquiries route strictly into that dealership's isolated CRM workspace.

#### `instagram_basic`
> **Justification:** Used during `GET /me/accounts` to detect the Instagram Business/Creator account linked to the dealership's selected Facebook Page (ID, `@username`, and profile picture) so the dealer can visually confirm which Instagram account is connected.

#### `instagram_content_publish`
> **Justification:** Dealerships publish vehicle photo posts and multi-image carousels (up to 10 photos) with compliant Australian Drive-Away pricing captions directly to their own linked Instagram Business account via `/{ig-user-id}/media` and `/{ig-user-id}/media_publish`.

#### `business_management`
> **Justification:** Many Australian dealerships manage their Facebook Pages and linked Instagram Business accounts inside a Meta Business Portfolio rather than directly on a personal profile. `business_management` ensures `GET /me/accounts` can discover Pages assigned via Business Portfolio so multi-branch dealership admins can select and connect the correct Page.

#### `leads_retrieval`
> **Justification:** When a prospective car buyer submits a Facebook or Instagram Lead Ad form belonging to a connected dealership Page, Meta sends a `leadgen` webhook to `https://carfire.co.uk/api/webhooks/meta`. Carfire then calls `GET /{leadgen-id}` to retrieve the buyer's submitted name, phone, email, and vehicle enquiry fields and create the lead instantly inside that dealership's private CRM pipeline. Dealers can also run a manual catch-up sync via `/{page-id}/leadgen_forms` and `/{form-id}/leads`.

#### `pages_messaging`
> **Justification:** Dealership sales reps view and reply to buyer enquiries sent to their connected Facebook Page via Messenger directly inside Carfire's Unified Lead Chat Hub (`/admin/leads/[id]`). Replies are strictly initiated in response to buyer messages inside Meta's 24-hour standard messaging window using `messaging_type: "RESPONSE"`.

#### `instagram_manage_messages`
> **Justification:** Dealership sales reps view and respond to buyer Instagram Direct Messages sent to the dealership's connected Instagram Business account directly inside Carfire's Unified Lead Chat Hub (`/admin/leads/[id]`), keeping vehicle enquiries, attachments, and follow-up tasks in one CRM thread.

---

### App 2: `Carfire WA` (`1202931285600678`)

#### `whatsapp_business_management`
> **Justification:** Carfire allows each subscribing dealership to connect its own WhatsApp Business Account (WABA) inside `/admin/marketing/social`. Carfire calls `GET /{phone-number-id}?fields=id,display_phone_number,verified_name,quality_rating` strictly to verify ownership, display the dealer's verified business name/number, and show connection health inside their private CRM dashboard.

#### `whatsapp_business_messaging`
> **Justification:** Enables two-way customer support messaging between car buyers and dealership sales staff inside Carfire's Unified Lead Chat Hub (`/admin/leads/[id]`). Inbound buyer messages arrive via webhook (`whatsapp_business_account:messages`) and outbound replies (text, vehicle photos, quotes/PDFs) are sent via `POST /{phone-number-id}/messages` strictly within Meta's 24-hour customer service window.

---

## 6. Screencast Recording Scripts (Upload 1 Video Per App)

Meta reviewers reject apps where the video skips the OAuth dialog, uses mock data without showing the real UI, or fails to show the result on Facebook/Instagram/WhatsApp. Record at **1080p**, English UI, clear cursor movement, no rushing (speak or add clean captions).

### Screencast A — App 1: `Carfire` (3–4 Minutes)

1. **`0:00 – 0:25` (Intro & Login):** Show `https://carfire.co.uk/login` → log into your demo dealership account → land on `/admin/marketing/social`.
2. **`0:25 – 1:10` (Meta OAuth & Page Picker):**
   - Click **Connect Facebook & Instagram**.
   - Show the **real Facebook OAuth permission dialog** clearly displaying every requested scope and Page selection.
   - Complete authorization and show the connected Page name + `@instagram` handle appearing inside `/admin/marketing/social`.
3. **`1:10 – 2:00` (FB & IG Publishing):**
   - Open a published vehicle in Inventory (or the composer on `/admin/marketing/social`).
   - Click **Post FB / IG**, pick both Facebook and Instagram, show the caption with Drive-Away price, and click **Publish**.
   - Switch browser tab to the actual **Facebook Page** and **Instagram Business profile** and refresh to prove the live post appeared!
4. **`2:00 – 2:45` (Lead Ads Sync):**
   - Toggle **Lead Ads Sync** ON in `/admin/marketing/social`.
   - Submit a test lead using **Meta's Lead Ads Testing Tool** (for the connected Page).
   - Switch to `/admin/leads` in Carfire CRM and refresh to show the new lead arriving automatically with source `Facebook Lead Ad` / `Instagram Lead Ad`.
5. **`2:45 – 3:35` (Messenger & IG DM Inbox):**
   - Toggle **Unified Social Inbox** ON.
   - Send a DM from a second test Facebook/Instagram account to the dealership Page/IG account.
   - Open the lead inside `/admin/leads/[id]` → reply in the **Messenger / IG** composer tab.
   - Switch back to the buyer's Messenger/IG chat and prove the reply arrived live!
6. **`3:35 – 4:00` (Disconnect / Data Deletion):**
   - Show `https://carfire.co.uk/data-deletion` and briefly show the **Disconnect** button inside `/admin/marketing/social`.

### Screencast B — App 2: `Carfire WA` (2–3 Minutes)

1. **`0:00 – 0:35` (Connect WABA):** Log into Carfire CRM → `/admin/marketing/social` → show the **WhatsApp Business Cloud API** card displaying Phone Number ID, WABA ID, Verified Name, and `Live 2-Way Active`.
2. **`0:35 – 1:25` (Inbound Buyer WhatsApp Message):**
   - From a test phone / WhatsApp Web, send a message (e.g. *"Hi, is the Toyota Corolla still available?"*) to the connected WhatsApp Business number.
   - Show the lead and message appearing instantly inside Carfire `/admin/leads/[id]` under the **WhatsApp** tab.
3. **`1:25 – 2:10` (Outbound Reply & Media):**
   - Reply from Carfire CRM with a text message (and optionally attach a vehicle photo/PDF quote).
   - Switch back to the buyer's WhatsApp window and prove the reply was delivered in real time.
4. **`2:10 – 2:30` (Disconnect & Privacy):** Show the **Disconnect** / **Pause API** control and `https://carfire.co.uk/data-deletion`.

---

## 7. Reviewer Test Account Instructions (Template)

Fill this inside **Meta App Review → Verification Details** (do NOT commit real passwords to git):

```text
App URL: https://carfire.co.uk/login
Test Dealership Account Email: <dedicated-reviewer-email>
Test Dealership Account Password: <stored-only-in-Meta-App-Review-form>
Role: Dealership Owner (Growth/Scale plan enabled — Meta Social Suite unlocked)

Step-by-Step Testing:
1. Sign in at https://carfire.co.uk/login with the credentials above.
2. Open Marketing -> Social Media (/admin/marketing/social).
3. Click "Connect Facebook & Instagram" to test the Meta OAuth dialog and connect a test Facebook Page / Instagram Business account.
4. Use the Vehicle Publisher card to publish a test post to Facebook/Instagram.
5. Toggle "Lead Ads Sync" and "Unified Social Inbox" ON, send a test lead or DM to the connected Page, and open Leads (/admin/leads) to view/reply.
6. For Data Deletion: visit https://carfire.co.uk/data-deletion or remove Carfire from Facebook Business Integrations to trigger our verified callback at https://carfire.co.uk/api/webhooks/meta/data-deletion.
```

> **Tip:** Make sure the reviewer's test dealership account has **Meta Social Suite enabled** (on Growth/Scale plan OR `Force ON` in `/super-admin`) so they never hit the `PRO` upgrade lock screen!

---

## 8. WhatsApp "Become a Tech Provider" & Embedded Signup Roadmap

In your `Carfire WA` (`1202931285600678`) dashboard, you saw **WhatsApp → Become Tech Provider**.

| Onboarding Stage | How Dealers Connect WhatsApp | When to Use |
|---|---|---|
| **Stage 1 (Live Right Now — `WA-01`)** | Dealer creates/uses their own Meta Business Portfolio + System User token → pastes `WABA ID`, `Phone Number ID` & permanent token in `/admin/marketing/social`. | Early pilot dealers (1–10 dealers). Zero extra Meta Tech Provider wait required to start testing. |
| **Stage 2 (External Scale — Tech Provider + Embedded Signup)** | Click **Start onboarding** under **WhatsApp → Become Tech Provider** → pass Business Verification + App Review (`whatsapp_business_management`, `whatsapp_business_messaging`) → add Meta Embedded Signup popup so paying dealers click **"Continue with Facebook"** and connect their number in 60 seconds without generating tokens manually. | Public self-serve launch for external paying dealerships. |

---

## 9. Common Meta App Review Rejection Pitfalls (Check Before Clicking Submit)

- [ ] **Missing Terms URL or App Icon:** Both apps must have `https://carfire.co.uk/terms`, `https://carfire.co.uk/privacy`, `https://carfire.co.uk/api/webhooks/meta/data-deletion`, and a 1024×1024 PNG icon.
- [ ] **Wrong Data Deletion Setting:** Switch `User data deletion` from *Data deletion instructions URL* to **`Data deletion callback URL`** (`https://carfire.co.uk/api/webhooks/meta/data-deletion`).
- [ ] **Requesting Unused Permissions:** Do NOT request permissions you don't demonstrate in the video (e.g. `ads_management`, `instagram_manage_insights`). Only request the exact scopes in Section 5.
- [ ] **Unlisted Test Credentials / Locked Feature:** Verify the reviewer login lands in an active dealership with **Meta Social Suite ON** and at least 2 published vehicles with real photos (Instagram rejects posts without photos).
- [ ] **Not Switching to Live Mode After Approval:** Once approved, toggle **App Mode: Development → Live** at the top of **both** `Carfire` and `Carfire WA` dashboards so live production webhooks begin flowing immediately.
- [ ] **Business Verification Pending:** App Review can pass or hold until Business Verification completes — start Business Verification first.

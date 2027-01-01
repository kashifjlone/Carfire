# Oracle Cloud (OCI) Production Migration Guide (`INFRA-01`)
**Zero-Monthly-Cost Self-Hosted Supabase + Hardened `coturn` TURN Server for Carfire SaaS**

> [!TIP]
> **Recommended Architecture (Option A — Hybrid, Zero Downtime):**
> Keep your **Next.js 15 frontend on Vercel** (`syd1`, instant deploys & custom domain SSL) and run **Supabase (Postgres + Auth + PostgREST + Realtime HTTP Broadcast + Kong) + Caddy HTTPS + `coturn` TURN server** on an **Oracle Cloud Always Free Ampere A1 VM** (`ap-southeast-2` Sydney).
> - **Monthly DB / Realtime / TURN cost:** **\$0**
> - **WebRTC Live Voice reliability:** **~99–100%** across 4G/5G carrier NAT & office firewalls (via `coturn`)
> - **Idle RAM usage:** ~1.8 GB out of 24 GB (huge headroom for growth)
> - **Optional Option B (Full OCI):** Pass `--profile app` to `docker compose` to also run the Next.js container behind Caddy on the same VM.

---

## 1. Files Included in This Kit

| File | Purpose |
|---|---|
| `deploy/oci/docker-compose.yml` | ARM64/AMD64 production stack (`caddy`, `db`, `auth`, `rest`, `realtime`, `kong`, `coturn`, optional `app`) |
| `deploy/oci/Caddyfile` | Automatic Let's Encrypt HTTPS proxy for `api.<domain>` (only exposes `/auth/v1/*`, `/rest/v1/*`, `/realtime/v1/*`) |
| `deploy/oci/kong.yml.template` | Declarative Kong routes including `POST /realtime/v1/api/broadcast` (`CRM-13`) |
| `deploy/oci/turnserver.conf.template` | Hardened `coturn` config blocking RFC1918/loopback/metadata (`169.254.169.254`) SSRF relay abuse |
| `deploy/oci/.env.oci.example` | Complete documented env template matching every `process.env.*` key in `src/` |
| `deploy/oci/scripts/generate-secrets.sh` | Generates strong random secrets & valid HS256 `ANON_KEY` / `SERVICE_ROLE_KEY` JWTs (`chmod 600`) |
| `deploy/oci/scripts/init-oci.sh` | Safely renders `kong.yml` & `turnserver.conf` from `.env.oci` (`chmod 600`) |
| `deploy/oci/scripts/migrate-from-supabase.sh` | Dumps `auth.users`/`auth.identities` + `public`/`private` schemas & data from Supabase Cloud → restores to OCI with row-count verification |
| `deploy/oci/scripts/backup-db.sh` | Automated daily compressed `pg_dump` with integrity check, 14-day rotation & optional Cloudflare R2 `rclone` offsite sync |
| `deploy/oci/scripts/verify-stack.sh` | Smoke tests Docker health, Caddy HTTPS, Auth, PostgREST, Realtime Broadcast (`CRM-13`), and `coturn` port 3478 |

---

## 2. Step 1 — Provision OCI Always Free VM (Sydney)

1. In Oracle Cloud Console, choose **Home Region: Australia East (Sydney)** for <15 ms latency to AU dealerships and Australian Privacy Act alignment.
2. **Compute → Instances → Create Instance:**
   - **Shape:** `VM.Standard.A1.Flex` (Ampere ARM64 — **Always Free** up to 4 OCPU / 24 GB RAM total)
   - **OS Image:** Ubuntu 24.04 Minimal (aarch64)
   - **Boot Volume:** 100 GB (Always Free includes 200 GB total block storage)
   - **Networking:** Assign a **Reserved Public IPv4** so DNS & `coturn` `external-ip` never change across reboots.
   - **SSH Key:** Upload your public SSH key (disable password login).

---

## 3. Step 2 — Open Firewall Ports (OCI Security List **AND** Ubuntu `iptables`)

> [!IMPORTANT]
> Oracle Ubuntu VMs have **two** firewalls: the **OCI VCN Security List** AND the VM's built-in **Ubuntu `iptables`**. Both must allow the ports below. Do **NOT** open `5432` (Postgres stays bound to `127.0.0.1` only!).

| Port / Protocol | Purpose | Exposure |
|---|---|---|
| `22/tcp` | SSH admin access | **Your IP only** |
| `80/tcp`, `443/tcp`, `443/udp` | Caddy Let's Encrypt HTTPS + HTTP/3 | `0.0.0.0/0` |
| `3478/udp`, `3478/tcp` | `coturn` STUN/TURN signaling | `0.0.0.0/0` |
| `5349/tcp` | `coturn` TURNS (TLS, optional) | `0.0.0.0/0` |
| `49152-49200/udp` | `coturn` WebRTC media relay ports | `0.0.0.0/0` |

On the Ubuntu VM, open the rules cleanly and install Docker:
```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --match multiport --dports 80,443,3478,5349 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p udp --dports 443,3478 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 49152:49200 -j ACCEPT
sudo netfilter-persistent save

# Install Docker Engine + Compose plugin + PostgreSQL 15 client tools
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
sudo apt-get update && sudo apt-get install -y postgresql-client-15 rclone
# Log out and back in so docker group applies
```

---

## 4. Step 3 — DNS Records (Cloudflare / Registrar)

Create two `A` records pointing to your OCI Reserved Public IP (`OCI_PUBLIC_IP`):

| Type | Name | Value | Cloudflare Proxy |
|---|---|---|---|
| `A` | `api` (`api.carfire.co.uk`) | `<OCI_PUBLIC_IP>` | **DNS Only (Grey Cloud)** recommended so Caddy issues Let's Encrypt certs & WebSockets stay direct |
| `A` | `turn` (`turn.carfire.co.uk`) | `<OCI_PUBLIC_IP>` | **DNS Only (Grey Cloud) — MANDATORY!** (Cloudflare orange proxy drops TURN UDP!) |

---

## 5. Step 4 — Deploy the OCI Stack

```bash
# Clone repo onto VM (or copy deploy/oci/ directory)
sudo mkdir -p /opt/carfire && sudo chown "$USER:$USER" /opt/carfire
git clone https://github.com/kashifjlone/Carfire.git /opt/carfire
cd /opt/carfire/deploy/oci

# 1. Generate strong secrets + valid Supabase HS256 ANON_KEY & SERVICE_ROLE_KEY
chmod +x scripts/*.sh
./scripts/generate-secrets.sh --write .env.oci

# 2. Edit domain, OCI_PUBLIC_IP, LETSENCRYPT_EMAIL, TURN_DOMAIN & SMTP keys
nano .env.oci
#    CRITICAL: If migrating an existing production DB, replace SOCIAL_TOKEN_ENCRYPTION_KEY
#    with the EXACT value currently set in Vercel so encrypted Meta/WhatsApp tokens stay readable!

# 3. Render kong.yml & turnserver.conf (chmod 600)
./scripts/init-oci.sh

# 4. Launch Supabase + Caddy + coturn
docker compose --env-file .env.oci up -d

# 5. Verify all services, HTTPS, Auth, PostgREST, Realtime Broadcast & coturn
./scripts/verify-stack.sh
```

> [!NOTE]
> **Using `coturn` immediately (before migrating Postgres):** You can run just `coturn` on a free OCI VM right now (`docker compose --env-file .env.oci up -d coturn`) and add the 3 `NEXT_PUBLIC_WEBRTC_TURN_*` vars to Vercel to fix 4G/5G/office firewall voice call drops while staying on Supabase Cloud Free Tier!

---

## 6. Step 5 — Migrate Data from Supabase Cloud → OCI Postgres

Run during a low-traffic window (typically completes in <30 seconds for <1 GB databases):

```bash
cd /opt/carfire/deploy/oci

# Find your Session Pooler / Direct connection URI in Supabase Cloud Dashboard -> Settings -> Database
export SOURCE_DATABASE_URL="postgresql://postgres.<ref>:<pass>@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require"

./scripts/migrate-from-supabase.sh
```

The script automatically:
1. Dumps `auth.users` & `auth.identities` (so all existing dealer logins & password hashes keep working!).
2. Dumps `public` and `private` schemas + all rows.
3. Restores both into OCI Postgres (`127.0.0.1:5432`).
4. Prints a side-by-side row-count comparison table (`SOURCE` vs `OCI_TARGET`).

If any newer migration in `supabase/migrations/` wasn't applied on Supabase Cloud yet (e.g., `20270101000001_marketing_broadcast_campaigns.sql`), apply it right after:
```bash
set -a && source .env.oci && set +a
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ../../supabase/migrations/20270101000001_marketing_broadcast_campaigns.sql
```

> [!WARNING]
> Users logged in on the old Supabase Cloud JWT secret will need to sign in **once** after cutover (expected when `JWT_SECRET` changes — passwords remain identical).

---

## 7. Step 6 — Zero-Downtime Vercel Cutover Checklist

Update these Environment Variables in **Vercel → Project Settings → Environment Variables** and trigger a redeploy:

- `NEXT_PUBLIC_SUPABASE_URL` → `https://api.carfire.co.uk`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` → `<ANON_KEY from .env.oci>`
- `SUPABASE_SERVICE_ROLE_KEY` → `<SERVICE_ROLE_KEY from .env.oci>`
- `NEXT_PUBLIC_WEBRTC_TURN_URL` → `turn:turn.carfire.co.uk:3478?transport=udp,turn:turn.carfire.co.uk:3478?transport=tcp`
- `NEXT_PUBLIC_WEBRTC_TURN_USERNAME` → `<TURN_USERNAME from .env.oci>`
- `NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL` → `<TURN_PASSWORD from .env.oci>`
- **Keep unchanged:** `SOCIAL_TOKEN_ENCRYPTION_KEY`, `STRIPE_*`, `META_*`, `R2_*`, `UPSTASH_*`, `BREVO_*`, `TWILIO_*`, `TURNSTILE_*`, `REALTIME_CHANNEL_SECRET`.

**No webhook URL changes required!** Because `carfire.co.uk` stays on the same domain, Meta Lead Ads, Messenger/IG DMs, WhatsApp Cloud API, and Stripe webhooks continue hitting `https://carfire.co.uk/api/webhooks/*` seamlessly.

Keep your old Supabase Cloud project paused/read-only for 7 days as an instant rollback safety net.

---

## 8. Dealer Domain Emails & OCI Port 25 Notice

> [!IMPORTANT]
> Oracle Cloud **blocks outbound TCP port 25 by default** to prevent spam abuse. Do **not** run a raw Postfix SMTP sender on the VM.

Both **GoTrue auth emails** (invites, password resets) and **Carfire transactional/marketing emails** (from custom dealer domains) should keep using **Brevo SMTP Relay on port `587`** (or Resend / AWS SES). Each dealer simply verifies their domain's SPF/DKIM DNS records once — zero IP warmup headaches and high inbox deliverability!

---

## 9. Automated Daily Backups & Disaster Recovery

Enable the daily compressed backup cron job at 02:15 UTC:
```bash
crontab -e
# Add:
15 2 * * * /opt/carfire/deploy/oci/scripts/backup-db.sh >> /var/log/carfire-backup.log 2>&1
```

**Optional offsite Cloudflare R2 sync:** Configure an `rclone` remote pointing to a **private** R2 bucket (e.g. `carfire-db-backups`) and set `R2_BACKUP_REMOTE=r2:carfire-db-backups` in `/opt/carfire/deploy/oci/.env.oci`.

**Restore command:**
```bash
gunzip -c /opt/carfire/deploy/oci/backups/carfire_YYYYMMDD_HHMMSSZ.sql.gz \
  | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
```

---

## 10. Optional Full Self-Hosted Next.js (Option B)

If you later want to leave Vercel completely too:
1. Point `carfire.co.uk` DNS `A` record to `<OCI_PUBLIC_IP>`.
2. Uncomment the `{$APP_DOMAIN}` block in `deploy/oci/Caddyfile`.
3. Fill all external app keys (R2, Stripe, Meta, Brevo, Turnstile, Upstash) in `.env.oci`.
4. Launch:
   ```bash
   docker compose --env-file .env.oci --profile app up -d --build
   ```

*(Note: For arbitrary dealer custom domains on Option B, add Caddy on-demand TLS with an internal `ask` verification endpoint backed by `public.resolve_host` rather than open wildcard cert issuance.)*

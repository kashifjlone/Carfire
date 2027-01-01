#!/usr/bin/env bash
# ==============================================================================
# Generate cryptographically strong secrets & valid Supabase HS256 JWTs
# Usage:
#   ./scripts/generate-secrets.sh --write .env.oci
#   ./scripts/generate-secrets.sh --print    (prints ONLY to stdout, do not log)
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OCI_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
MODE="${1:---write}"
TARGET_FILE="${2:-${OCI_DIR}/.env.oci}"

if ! command -v openssl >/dev/null 2>&1; then
  echo "ERROR: openssl is required." >&2
  exit 1
fi

b64url() {
  openssl base64 -A | tr '+/' '-_' | tr -d '='
}

sign_supabase_jwt() {
  local role="$1"
  local secret="$2"
  local iat exp header payload unsigned signature
  iat="$(date +%s)"
  # 10-year expiry (matches Supabase self-hosted standard for anon/service_role keys)
  exp="$((iat + 315360000))"
  header="$(printf '{"alg":"HS256","typ":"JWT"}' | b64url)"
  payload="$(printf '{"role":"%s","iss":"supabase","iat":%s,"exp":%s}' "$role" "$iat" "$exp" | b64url)"
  unsigned="${header}.${payload}"
  signature="$(printf '%s' "$unsigned" | openssl dgst -sha256 -hmac "$secret" -binary | b64url)"
  printf '%s.%s' "$unsigned" "$signature"
}

rand_alnum() {
  local len="$1"
  local out=""
  while [[ "${#out}" -lt "$len" ]]; do
    out+="$(openssl rand -base64 64 | tr -dc 'A-Za-z0-9')"
  done
  printf '%s' "${out:0:$len}"
}

rand_hex() {
  local bytes="$1"
  openssl rand -hex "$bytes"
}

POSTGRES_PASSWORD="$(rand_alnum 32)"
JWT_SECRET="$(rand_alnum 48)"
DB_ENC_KEY="$(rand_hex 8)" # 16 chars required by Supabase Realtime
REALTIME_SECRET_KEY_BASE="$(rand_hex 32)" # 64 hex chars
TURN_PASSWORD="$(rand_alnum 28)"

ANON_KEY="$(sign_supabase_jwt "anon" "$JWT_SECRET")"
SERVICE_ROLE_KEY="$(sign_supabase_jwt "service_role" "$JWT_SECRET")"

RATE_LIMIT_HMAC_SECRET="$(rand_hex 32)"
REALTIME_CHANNEL_SECRET="$(rand_hex 32)"
LIVE_CHAT_SECRET="$(rand_hex 32)"
LIVE_CHAT_TOKEN_SECRET="$(rand_hex 32)"
SOCIAL_TOKEN_ENCRYPTION_KEY="$(rand_hex 32)"
UNSUBSCRIBE_TOKEN_SECRET="$(rand_hex 32)"
CRON_SECRET="$(rand_hex 24)"

if [[ "$MODE" == "--print" ]]; then
  cat <<EOF
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
JWT_SECRET=${JWT_SECRET}
DB_ENC_KEY=${DB_ENC_KEY}
REALTIME_SECRET_KEY_BASE=${REALTIME_SECRET_KEY_BASE}
ANON_KEY=${ANON_KEY}
SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}
TURN_PASSWORD=${TURN_PASSWORD}
RATE_LIMIT_HMAC_SECRET=${RATE_LIMIT_HMAC_SECRET}
REALTIME_CHANNEL_SECRET=${REALTIME_CHANNEL_SECRET}
LIVE_CHAT_SECRET=${LIVE_CHAT_SECRET}
LIVE_CHAT_TOKEN_SECRET=${LIVE_CHAT_TOKEN_SECRET}
SOCIAL_TOKEN_ENCRYPTION_KEY=${SOCIAL_TOKEN_ENCRYPTION_KEY}
UNSUBSCRIBE_TOKEN_SECRET=${UNSUBSCRIBE_TOKEN_SECRET}
CRON_SECRET=${CRON_SECRET}
EOF
  exit 0
fi

if [[ "$MODE" != "--write" ]]; then
  echo "Usage: $0 [--write <env-file> | --print]" >&2
  exit 1
fi

if [[ ! -f "$TARGET_FILE" ]]; then
  if [[ -f "${OCI_DIR}/.env.oci.example" ]]; then
    cp "${OCI_DIR}/.env.oci.example" "$TARGET_FILE"
    echo "Created ${TARGET_FILE} from .env.oci.example"
  else
    echo "ERROR: ${TARGET_FILE} and .env.oci.example not found." >&2
    exit 1
  fi
fi

set_kv() {
  local key="$1"
  local val="$2"
  if grep -qE "^${key}=" "$TARGET_FILE"; then
    local escaped
    escaped="$(printf '%s' "$val" | sed 's/[&|]/\\&/g')"
    sed -i.bak "s|^${key}=.*|${key}=${escaped}|" "$TARGET_FILE"
    rm -f "${TARGET_FILE}.bak"
  else
    printf '\n%s=%s\n' "$key" "$val" >>"$TARGET_FILE"
  fi
}

set_kv "POSTGRES_PASSWORD" "$POSTGRES_PASSWORD"
set_kv "JWT_SECRET" "$JWT_SECRET"
set_kv "DB_ENC_KEY" "$DB_ENC_KEY"
set_kv "REALTIME_SECRET_KEY_BASE" "$REALTIME_SECRET_KEY_BASE"
set_kv "ANON_KEY" "$ANON_KEY"
set_kv "SERVICE_ROLE_KEY" "$SERVICE_ROLE_KEY"
set_kv "NEXT_PUBLIC_SUPABASE_ANON_KEY" "$ANON_KEY"
set_kv "SUPABASE_SERVICE_ROLE_KEY" "$SERVICE_ROLE_KEY"
set_kv "DATABASE_URL" "postgresql://postgres:${POSTGRES_PASSWORD}@127.0.0.1:5432/postgres"
set_kv "TURN_PASSWORD" "$TURN_PASSWORD"
set_kv "NEXT_PUBLIC_WEBRTC_TURN_CREDENTIAL" "$TURN_PASSWORD"
set_kv "RATE_LIMIT_HMAC_SECRET" "$RATE_LIMIT_HMAC_SECRET"
set_kv "REALTIME_CHANNEL_SECRET" "$REALTIME_CHANNEL_SECRET"
set_kv "LIVE_CHAT_SECRET" "$LIVE_CHAT_SECRET"
set_kv "LIVE_CHAT_TOKEN_SECRET" "$LIVE_CHAT_TOKEN_SECRET"
set_kv "SOCIAL_TOKEN_ENCRYPTION_KEY" "$SOCIAL_TOKEN_ENCRYPTION_KEY"
set_kv "UNSUBSCRIBE_TOKEN_SECRET" "$UNSUBSCRIBE_TOKEN_SECRET"
set_kv "CRON_SECRET" "$CRON_SECRET"

chmod 600 "$TARGET_FILE"

echo "OK: Generated fresh secrets & HS256 JWTs into ${TARGET_FILE} (chmod 600)."
echo "Next steps:"
echo "  1. Edit OCI_PUBLIC_IP, SUPABASE_PUBLIC_HOST, LETSENCRYPT_EMAIL, TURN_DOMAIN, SMTP_*, and R2/Stripe/Meta keys in ${TARGET_FILE}."
echo "  2. If migrating an existing production DB, COPY your existing SOCIAL_TOKEN_ENCRYPTION_KEY from Vercel so encrypted Meta/WhatsApp tokens stay readable!"
echo "  3. Run: ./scripts/init-oci.sh"

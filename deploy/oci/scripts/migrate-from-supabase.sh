#!/usr/bin/env bash
# ==============================================================================
# Zero-Data-Loss Migration: Managed Supabase Cloud -> OCI Self-Hosted Postgres
#
# Prerequisites:
#   - `pg_dump` & `psql` installed (postgresql-client-15+)
#   - OCI stack already running (`docker compose --env-file .env.oci up -d db auth`)
#   - SOURCE_DATABASE_URL exported (use Supabase Direct or Session Pooler URI)
#
# Usage:
#   SOURCE_DATABASE_URL="postgresql://postgres.xxx:pass@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?sslmode=require" \
#     ./scripts/migrate-from-supabase.sh
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OCI_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
REPO_ROOT="$(cd "${OCI_DIR}/../.." && pwd)"
ENV_FILE="${OCI_DIR}/.env.oci"

if [[ -z "${SOURCE_DATABASE_URL:-}" ]]; then
  echo "ERROR: Export SOURCE_DATABASE_URL pointing to your existing Supabase Cloud database." >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: ${ENV_FILE} not found." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

TARGET_DATABASE_URL="${TARGET_DATABASE_URL:-postgresql://postgres:${POSTGRES_PASSWORD}@127.0.0.1:5432/${POSTGRES_DB:-postgres}}"
DUMP_DIR="${OCI_DIR}/backups/migration_$(date +%Y%m%d_%H%M%S)"
mkdir -p "$DUMP_DIR"
chmod 700 "$DUMP_DIR"

echo "==> [1/5] Dumping auth.users & auth.identities data from Supabase Cloud..."
pg_dump "$SOURCE_DATABASE_URL" \
  --data-only \
  --no-owner \
  --no-privileges \
  --table=auth.users \
  --table=auth.identities \
  --file="${DUMP_DIR}/auth_data.sql"

echo "==> [2/5] Dumping public & private schemas + data from Supabase Cloud..."
pg_dump "$SOURCE_DATABASE_URL" \
  --schema=public \
  --schema=private \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --file="${DUMP_DIR}/app_schema_and_data.sql"

echo "==> [3/5] Restoring auth.users & auth.identities into OCI Postgres..."
psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction \
  -c "SET session_replication_role = 'replica';" \
  -f "${DUMP_DIR}/auth_data.sql"

echo "==> [4/5] Restoring public & private schemas + data into OCI Postgres..."
psql "$TARGET_DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f "${DUMP_DIR}/app_schema_and_data.sql"

echo "==> [5/5] Verifying row counts between source and target..."
TABLES=(
  "auth.users"
  "public.dealerships"
  "public.branches"
  "public.memberships"
  "public.vehicles"
  "public.leads"
  "public.customers"
  "public.social_connections"
  "public.whatsapp_connections"
)

printf "\n%-32s %12s %12s\n" "TABLE" "SOURCE" "OCI_TARGET"
printf "%-32s %12s %12s\n" "--------------------------------" "------------" "------------"

for tbl in "${TABLES[@]}"; do
  src_cnt="$(psql "$SOURCE_DATABASE_URL" -tAc "SELECT count(*) FROM ${tbl};" 2>/dev/null || echo "N/A")"
  dst_cnt="$(psql "$TARGET_DATABASE_URL" -tAc "SELECT count(*) FROM ${tbl};" 2>/dev/null || echo "N/A")"
  printf "%-32s %12s %12s\n" "$tbl" "$src_cnt" "$dst_cnt"
done

echo ""
echo "OK: Migration dump saved to ${DUMP_DIR} (delete or encrypt once verified)."
echo "If any newer migrations exist in ${REPO_ROOT}/supabase/migrations/ not yet in source, apply them via:"
echo "  psql \"\$TARGET_DATABASE_URL\" -v ON_ERROR_STOP=1 -f supabase/migrations/<file>.sql"
echo "Reminder: Keep SOCIAL_TOKEN_ENCRYPTION_KEY identical to Vercel so encrypted Meta/WhatsApp tokens decrypt cleanly!"

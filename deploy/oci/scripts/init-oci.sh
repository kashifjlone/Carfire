#!/usr/bin/env bash
# ==============================================================================
# Render kong.yml & turnserver.conf from templates using deploy/oci/.env.oci
# Ensures secret-bearing rendered files have chmod 600 permissions.
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OCI_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${1:-${OCI_DIR}/.env.oci}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: ${ENV_FILE} not found. Run ./scripts/generate-secrets.sh --write .env.oci first." >&2
  exit 1
fi

# Safely load env vars
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

required_vars=(
  OCI_PUBLIC_IP
  SUPABASE_PUBLIC_HOST
  LETSENCRYPT_EMAIL
  ANON_KEY
  SERVICE_ROLE_KEY
  POSTGRES_PASSWORD
  JWT_SECRET
  DB_ENC_KEY
  REALTIME_SECRET_KEY_BASE
  TURN_REALM
  TURN_USERNAME
  TURN_PASSWORD
)

missing=0
for var in "${required_vars[@]}"; do
  val="${!var:-}"
  if [[ -z "$val" || "$val" == CHANGE_ME_* ]]; then
    echo "ERROR: ${var} is unset or still a CHANGE_ME placeholder in ${ENV_FILE}." >&2
    missing=1
  fi
done

if [[ "$missing" -ne 0 ]]; then
  exit 1
fi

escape_sed() {
  printf '%s' "$1" | sed 's/[&|]/\\&/g'
}

# 1. Render kong.yml
sed \
  -e "s|__ANON_KEY__|$(escape_sed "$ANON_KEY")|g" \
  -e "s|__SERVICE_ROLE_KEY__|$(escape_sed "$SERVICE_ROLE_KEY")|g" \
  "${OCI_DIR}/kong.yml.template" >"${OCI_DIR}/kong.yml"
chmod 600 "${OCI_DIR}/kong.yml"

# 2. Render turnserver.conf
sed \
  -e "s|__OCI_PUBLIC_IP__|$(escape_sed "$OCI_PUBLIC_IP")|g" \
  -e "s|__TURN_REALM__|$(escape_sed "$TURN_REALM")|g" \
  -e "s|__TURN_USERNAME__|$(escape_sed "$TURN_USERNAME")|g" \
  -e "s|__TURN_PASSWORD__|$(escape_sed "$TURN_PASSWORD")|g" \
  "${OCI_DIR}/turnserver.conf.template" >"${OCI_DIR}/turnserver.conf"
chmod 600 "${OCI_DIR}/turnserver.conf"

# 3. Ensure local backup directory exists
mkdir -p "${OCI_DIR}/backups"
chmod 700 "${OCI_DIR}/backups"

echo "OK: Rendered kong.yml and turnserver.conf (chmod 600) and ensured backups/ directory."
echo "Ready to launch:"
echo "  cd ${OCI_DIR} && docker compose --env-file .env.oci up -d"

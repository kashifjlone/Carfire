#!/usr/bin/env bash
# ==============================================================================
# Smoke Test & Verification Script for OCI Self-Hosted Carfire Stack
# Checks: containers, Caddy HTTPS, Auth, PostgREST, Realtime Broadcast & coturn
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OCI_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${OCI_DIR}/.env.oci"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: ${ENV_FILE} not found." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

BASE_URL="https://${SUPABASE_PUBLIC_HOST}"
FAILED=0

pass() { echo "  [PASS] $1"; }
fail() { echo "  [FAIL] $1" >&2; FAILED=1; }

echo "==> 1. Docker Container Health"
cd "$OCI_DIR"
docker compose --env-file .env.oci ps

echo ""
echo "==> 2. Caddy HTTPS Edge (${BASE_URL}/healthz)"
if curl -sfS --max-time 8 "${BASE_URL}/healthz" | grep -q "^ok$"; then
  pass "HTTPS reverse proxy healthy"
else
  fail "Caddy /healthz did not return ok"
fi

echo ""
echo "==> 3. GoTrue Auth API (${BASE_URL}/auth/v1/health)"
AUTH_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -H "apikey: ${ANON_KEY}" "${BASE_URL}/auth/v1/health")"
if [[ "$AUTH_CODE" == "200" ]]; then
  pass "Auth health HTTP ${AUTH_CODE}"
else
  fail "Auth health returned HTTP ${AUTH_CODE}"
fi

echo ""
echo "==> 4. PostgREST API (${BASE_URL}/rest/v1/)"
REST_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}" "${BASE_URL}/rest/v1/")"
if [[ "$REST_CODE" == "200" ]]; then
  pass "PostgREST reachable HTTP ${REST_CODE}"
else
  fail "PostgREST returned HTTP ${REST_CODE}"
fi

echo ""
echo "==> 5. Supabase Realtime HTTP Broadcast (CRM-13 Push API)"
RT_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 -X POST \
  -H "Content-Type: application/json" \
  -H "apikey: ${SERVICE_ROLE_KEY}" \
  -H "Authorization: Bearer ${SERVICE_ROLE_KEY}" \
  -d '{"messages":[{"topic":"smoke_check_ping","event":"lead_activity","payload":{"event":"lead_activity","at":"2027-01-01T00:00:00Z"}}]}' \
  "${BASE_URL}/realtime/v1/api/broadcast")"
if [[ "$RT_CODE" == "202" || "$RT_CODE" == "200" ]]; then
  pass "Realtime HTTP Broadcast accepted HTTP ${RT_CODE}"
else
  fail "Realtime HTTP Broadcast returned HTTP ${RT_CODE}"
fi

echo ""
echo "==> 6. coturn TURN/STUN Port 3478 (WebRTC Live Voice)"
if ss -tulnp 2>/dev/null | grep -qE ':3478\b'; then
  pass "coturn listening on port 3478"
else
  fail "Nothing listening on port 3478 (check docker logs carfire-coturn)"
fi

echo ""
if [[ "$FAILED" -ne 0 ]]; then
  echo "RESULT: One or more checks FAILED. Review logs via: docker compose --env-file .env.oci logs -f" >&2
  exit 1
fi

echo "RESULT: All OCI self-hosted checks PASSED!"

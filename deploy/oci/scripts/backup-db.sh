#!/usr/bin/env bash
# ==============================================================================
# Automated Daily Compressed Postgres Backup + Optional Offsite R2 Sync
# Add to crontab (`crontab -e`):
#   15 2 * * * /opt/carfire/deploy/oci/scripts/backup-db.sh >> /var/log/carfire-backup.log 2>&1
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OCI_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${OCI_DIR}/.env.oci"
BACKUP_DIR="${OCI_DIR}/backups"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%d_%H%M%SZ)"
BACKUP_FILE="${BACKUP_DIR}/carfire_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

echo "[$(date -u +%FT%TZ)] Starting backup -> ${BACKUP_FILE}"

docker exec carfire-supabase-db pg_dump \
  -U "${POSTGRES_USER:-postgres}" \
  -d "${POSTGRES_DB:-postgres}" \
  --schema=public \
  --schema=private \
  --schema=auth \
  --no-owner \
  --no-privileges \
  | gzip -9 >"${BACKUP_FILE}"

# Verify gzip archive integrity and non-zero size
gzip -t "$BACKUP_FILE"
SIZE_BYTES="$(wc -c <"$BACKUP_FILE")"
if [[ "$SIZE_BYTES" -lt 1024 ]]; then
  echo "ERROR: Backup file is unexpectedly small (${SIZE_BYTES} bytes)!" >&2
  exit 1
fi
chmod 600 "$BACKUP_FILE"
echo "[$(date -u +%FT%TZ)] Verified local backup (${SIZE_BYTES} bytes)."

# Optional offsite upload to Cloudflare R2 / S3 via rclone
if [[ -n "${R2_BACKUP_REMOTE:-}" ]] && command -v rclone >/dev/null 2>&1; then
  echo "[$(date -u +%FT%TZ)] Uploading offsite copy to ${R2_BACKUP_REMOTE}..."
  rclone copy "$BACKUP_FILE" "$R2_BACKUP_REMOTE"
  echo "[$(date -u +%FT%TZ)] Offsite upload complete."
fi

# Retention pruning
find "$BACKUP_DIR" -name 'carfire_*.sql.gz' -type f -mtime +"${RETENTION_DAYS}" -delete
echo "[$(date -u +%FT%TZ)] Backup complete (retention=${RETENTION_DAYS} days)."

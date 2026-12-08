#!/bin/sh
# ONE-TIME cutover on the NAS: old stack (Postgres + Redis + MinIO + edge + built
# updater, deploy/compose.prod.yaml) -> new stack (SQLite + images folder, image
# from ghcr.io, deploy/synology/compose.yaml). Deleted from the repo afterwards.
#
# Run on the NAS, after `git pull` and after GitHub has published the new image,
# while the OLD stack is still running:
#     cd /volume1/docker/trove && sudo TS_HOST=trove.<your-tailnet>.ts.net sh deploy/synology/migrate-to-sqlite.sh
#
# It only READS the old database and bucket. Old containers are removed, but their
# volumes (trove_pgdata, trove_miniodata, trove_redisdata) are kept for rollback,
# plus a pg_dump and the old .env in $BACKUP_DIR.
set -eu

REPO=$(cd "$(dirname "$0")/../.." && pwd)
NEW="$REPO/deploy/synology"
OLD_ENV="$REPO/deploy/.env"
NEW_ENV="$NEW/.env"
DATA="$NEW/data"
BACKUP_DIR=${BACKUP_DIR:-/volume1/docker/_trove-sqlite-backup}
TS_HOST=${TS_HOST:-}

log() { printf '\033[1;36m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mERROR:\033[0m %s\n' "$*" >&2; exit 1; }
# Value of KEY from an env file (tolerates `KEY=value   # comment`).
getval() { grep -E "^[[:space:]]*$1=" "$2" 2>/dev/null | head -n1 | sed -E "s/^[[:space:]]*$1=//" | awk '{print $1}'; }

# ── Preflight ────────────────────────────────────────────────────────────────
docker info >/dev/null 2>&1 || die "Cannot talk to Docker (run with sudo)."
[ -f "$OLD_ENV" ] || die "Old env not found at $OLD_ENV."
[ -n "$TS_HOST" ] || die "Set TS_HOST to the Tailscale hostname, e.g. sudo TS_HOST=trove.<your-tailnet>.ts.net sh $0"
docker ps --format '{{.Names}}' | grep -qx trove-db-1 || die "Old Postgres (trove-db-1) isn't running; start the old stack first."
docker ps --format '{{.Names}}' | grep -qx trove-minio-1 || die "Old MinIO (trove-minio-1) isn't running; start the old stack first."
[ ! -f "$DATA/trove.db" ] || die "$DATA/trove.db already exists (already cut over? to retry a failed run: sudo rm -rf $DATA)."

PGPW=$(getval POSTGRES_PASSWORD "$OLD_ENV")
S3_KEY=$(getval S3_ACCESS_KEY_ID "$OLD_ENV")
S3_SEC=$(getval S3_SECRET_ACCESS_KEY "$OLD_ENV")
S3_BUCKET=$(getval S3_BUCKET "$OLD_ENV")
JWT=$(getval JWT_SECRET "$OLD_ENV")
# A TS_AUTHKEY added to the new .env after a first (stopped) run wins.
TSKEY=$(getval TS_AUTHKEY "$NEW_ENV"); TSKEY=${TSKEY:-$(getval TS_AUTHKEY "$OLD_ENV")}
[ -n "$PGPW" ] && [ -n "$S3_KEY" ] && [ -n "$S3_SEC" ] && [ -n "$JWT" ] || die "Could not read POSTGRES_PASSWORD / S3 keys / JWT_SECRET from $OLD_ENV."
S3_BUCKET=${S3_BUCKET:-trove-images}

# ── 1. New env (carry over secrets; drop everything Postgres/Redis/S3/edge) ──
log "Writing $NEW_ENV"
{
	echo "JWT_SECRET=$JWT"
	echo "RP_NAME=Trove"
	echo "RP_ID=$TS_HOST"
	echo "ORIGIN=https://$TS_HOST"
	echo "TS_AUTHKEY=$TSKEY"
	echo "GHCR_USER=${GHCR_USER:-}"
	echo "GHCR_TOKEN=${GHCR_TOKEN:-}"
	for k in CLAUDE_CODE_OAUTH_TOKEN AI_MODEL RMBG_MODEL; do
		v=$(getval "$k" "$OLD_ENV")
		[ -n "$v" ] && echo "$k=$v"
	done
} >"$NEW_ENV"
chmod 600 "$NEW_ENV"
[ -n "$(getval TS_AUTHKEY "$NEW_ENV")" ] || die "TS_AUTHKEY is empty: add it to $NEW_ENV (login.tailscale.com -> Settings -> Keys) and re-run."

# ── 2. Pull the new image before any downtime ────────────────────────────────
log "Pulling the new images"
docker compose --env-file "$NEW_ENV" -f "$NEW/compose.yaml" pull

# ── 3. Freeze writes and back up ─────────────────────────────────────────────
log "Stopping the old app/updater/edge (downtime starts)"
docker stop trove-app-1 trove-updater-1 trove-edge-1 >/dev/null 2>&1 || true
mkdir -p "$BACKUP_DIR"
log "pg_dump -> $BACKUP_DIR/trovedb.dump"
docker exec trove-db-1 pg_dump -U postgres -Fc trovedb >"$BACKUP_DIR/trovedb.dump"
cp "$OLD_ENV" "$BACKUP_DIR/old.env"

# ── 4. Images: MinIO bucket -> data/images ───────────────────────────────────
log "Copying images from MinIO bucket $S3_BUCKET"
mkdir -p "$DATA/images"
docker run --rm --network trove_internal \
	-e MC_HOST_local="http://${S3_KEY}:${S3_SEC}@minio:9000" \
	-v "$DATA/images:/images" minio/mc mirror --overwrite "local/${S3_BUCKET}" /images

# ── 5. Database: Postgres -> data/trove.db ───────────────────────────────────
log "Copying the database into SQLite"
docker run --rm --network trove_internal \
	-v "$REPO/scripts:/src/scripts:ro" \
	-v "$REPO/prisma/migrations:/src/migrations:ro" \
	-v "$DATA:/data" \
	-e PG_URL="postgresql://postgres:${PGPW}@db:5432/trovedb" \
	-e SQLITE_PATH=/data/trove.db \
	-e MIGRATIONS_DIR=/src/migrations \
	node:24-slim sh -c '
		set -e
		mkdir -p /tmp/conv && cd /tmp/conv
		npm init -y >/dev/null
		npm pkg set type=module  # npm 11 writes "type": "commonjs"; the converter is ESM
		npm install --silent --no-audit --no-fund pg better-sqlite3@12
		cp /src/scripts/sqlite-migrate.ts /src/scripts/pg-to-sqlite.ts .
		node pg-to-sqlite.ts'
chown -R 1001:1001 "$DATA"

# ── 6. Swap stacks ───────────────────────────────────────────────────────────
log "Removing the old containers (volumes kept) and starting the new stack"
for c in $(docker ps -aq --filter label=com.docker.compose.project=trove); do
	docker rm -f "$c" >/dev/null
done
docker compose --env-file "$NEW_ENV" -f "$NEW/compose.yaml" up -d
docker network rm trove_internal trove_edge >/dev/null 2>&1 || true

PORT=$(getval APP_PORT "$NEW_ENV"); PORT=${PORT:-8784}
log "Waiting for the app on :$PORT"
i=0
until wget -qO- "http://localhost:$PORT/api/version" >/dev/null 2>&1; do
	i=$((i + 1)); [ "$i" -gt 60 ] && die "App didn't come up: sudo docker logs trove-app"
	sleep 2
done

cat <<EOF

Cutover complete.
  LAN:        http://<nas-ip>:$PORT        (password sign-in)
  Tailscale:  https://$TS_HOST  (password, then add a passkey on the Account page)

Check your items and photos. Rollback, if needed: the old volumes and
$BACKUP_DIR are untouched.

Once you're happy, remove the old pieces:
  sudo docker volume rm trove_pgdata trove_redisdata trove_miniodata
  sudo rm -rf $BACKUP_DIR $REPO/deploy/.env $REPO/deploy/certs
EOF

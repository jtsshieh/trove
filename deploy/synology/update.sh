#!/bin/sh
# Runs in the "updater" container (compose.yaml). Every $INTERVAL seconds it pulls
# the app's image; when GitHub has published a new one, it recreates only the app
# container, using the project name and folder compose recorded on the running one.
# The app applies any pending database migrations itself when it starts.
set -u
APP=trove-app
INTERVAL=${INTERVAL:-300}

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*"; }

# Only needed while the ghcr.io package is private.
if [ -n "${GHCR_TOKEN:-}" ]; then
	until echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null 2>&1; do
		log "ghcr.io login failed (check GHCR_USER/GHCR_TOKEN in .env); retrying in $INTERVAL s"
		sleep "$INTERVAL"
	done
fi
log "watching $APP every $INTERVAL s"

while :; do
	if image=$(docker inspect -f '{{.Config.Image}}' "$APP" 2>/dev/null); then
		if docker pull -q "$image" >/dev/null 2>&1; then
			latest=$(docker image inspect -f '{{.Id}}' "$image")
			running=$(docker inspect -f '{{.Image}}' "$APP")
			if [ "$latest" != "$running" ]; then
				project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$APP")
				dir=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$APP")
				log "new image $latest; recreating $APP"
				# --project-directory is the folder's path on the NAS, so ./data resolves
				# there; the files themselves are read from this container's /deploy mount.
				if docker compose -p "$project" --project-directory "$dir" -f /deploy/compose.yaml \
					--env-file /deploy/.env up -d --no-deps --force-recreate app; then
					log "updated to $(docker inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$APP")"
					docker image prune -f >/dev/null
				else
					log "recreate failed"
				fi
			fi
		else
			log "pull of $image failed"
		fi
	else
		log "$APP is not running; start the project first"
	fi
	sleep "$INTERVAL"
done

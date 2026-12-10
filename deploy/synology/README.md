# Hosting on a Synology NAS

The NAS runs three containers from `compose.yaml`:

- **app**: Trove, pulled from `ghcr.io/jtsshieh/trove` (GitHub builds it on every push to `main`). On your home network it's at **http://<nas-ip>:8784**.
- **tailscale**: joins your tailnet as `trove` and serves **https://trove.<your-tailnet>.ts.net**, reachable from any of your Tailscale devices, at home or away.
- **updater**: every 5 minutes, pulls the app image and recreates the app when GitHub has built a new one.

All data lives in `deploy/synology/data/` on the NAS: `trove.db` (SQLite) and `images/`. It is never in git or in the image. The app applies database migrations itself when it starts.

## One-time setup

### 1. Tailscale admin console (login.tailscale.com)

**Settings → Keys → Generate auth key**: leave the defaults and copy the key (`tskey-auth-…`). MagicDNS and HTTPS certificates must be on (DNS page).

### 2. Image access

The repo is public; make the package public too: github.com/jtsshieh → **Packages → trove → Package settings → Change visibility → Public**. Then the NAS needs no token. (If you keep it private, set `GHCR_USER` and a classic token with `read:packages` as `GHCR_TOKEN` in `.env`.)

### 3. On the NAS

**Control Panel → Terminal & SNMP**: enable SSH. Then `ssh jtsshieh@home-nas` and run:

```bash
cd /volume1/docker
git clone https://github.com/jtsshieh/trove.git
cd trove/deploy/synology
cp .env.example .env      # fill in JWT_SECRET (openssl rand -base64 48) and TS_AUTHKEY
chmod 600 .env
mkdir -p data && sudo chown -R 1001:1001 data
sudo docker compose up -d
```

It also appears in **Container Manager → Project**. Open **https://trove.<your-tailnet>.ts.net**; the first visit goes to `/setup` to create the admin account.

## Signing in

- **Tailscale address**: password or passkey. Passkeys are bound to this address (`RP_ID`).
- **LAN address** (`http://<nas-ip>:8784`): password only. Browsers only allow passkeys over HTTPS, and this address is plain HTTP on your home network.

## Updating

Push to `main`. The **image** workflow builds and publishes the image (a few minutes), and the updater recreates the app within 5 minutes after that. `/api/version` shows the commit that is live.

Pushes that only touch `*.md`, `deploy/` or `e2e/` don't build an image. Changes to this folder (`compose.yaml`, `serve.json`, `update.sh`) need applying by hand:

```bash
cd /volume1/docker/trove && git pull
cd deploy/synology && sudo docker compose up -d
```

To go back to an earlier build, set `image: ghcr.io/jtsshieh/trove:<commit sha>` in `compose.yaml` and run `sudo docker compose up -d`. The updater keeps whatever tag the app runs.

## Pushing data

After changing the data on the Mac, mount the NAS's `docker` share in Finder (Go → Connect to Server → `smb://home-nas/docker`), then:

```bash
npm run data:push
```

It copies the images the NAS doesn't have yet into `data/images/` (new files only; it never changes or deletes anything there), then a snapshot of `data/trove.db` as `data/trove.db.incoming`, and waits for the app to take it. The running app looks for that file every 3 seconds (and when it starts): it checks it with SQLite's `quick_check`, applies any migrations it's missing, backs up the live database to `data/backups/trove-before-swap-<time>.db` (keeping the last 5), and copies the new data into the live file. It does this without restarting: requests in flight finish on the old data, the next ones read the new. Anything written on the NAS since the last push is replaced (it's in that backup).

A file that fails the check or a migration is kept as `trove.db.incoming.rejected` (the reason is in `sudo docker logs trove-app`), and the old data stays live. If the app isn't running, the push reports "Not picked up"; the app swaps the file in when it starts. To push somewhere else, set `TROVE_NAS_DATA` to the destination folder (and `TROVE_LOCAL_DATA` to the source, default `./data`).

## Backups

Everything is in `data/`. For a consistent copy of the database while the app runs:

```bash
sudo docker exec trove-app node -e "new (require('better-sqlite3'))('/app/data/trove.db').backup('/app/data/backup.db')"
```

then back up `data/` (Hyper Backup, or copy it off the NAS).

## Logs

```bash
sudo docker logs -f trove-app        # server output, migrations, data pushes
sudo docker logs -f trove-updater    # image checks and updates
```

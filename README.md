# trove

A self-hosted whole-house inventory manager (closet, bathroom, electronics,
documents and trip packing), running on a Synology NAS.

Next.js app with Prisma on **SQLite**. All data is one database file plus an
images folder under `data/`; there are no database or storage services to run.

## Local development

```bash
npm install
cp .env.example .env    # fill in JWT_SECRET (openssl rand -base64 48)
npm run db:migrate      # creates data/trove.db
npm run db:seed         # optional: demo data + the dev admin user
npm run dev             # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run db:migrate` | Create/apply migrations (`prisma migrate dev`) |
| `npm run db:seed` / `db:reset` | Seed / drop + re-migrate + seed |
| `npm run lint` / `format` | oxlint / oxfmt |
| `npm run test:e2e` | Playwright suite (resets and reseeds the dev database) |
| `npm run test:unit` | Vitest |

Data lives in `data/` (git-ignored): `data/trove.db` and `data/images/`.

## Deployment

Every push to `main` builds the image in GitHub Actions
(`.github/workflows/image.yml`) and publishes it to `ghcr.io/jtsshieh/trove`. The
NAS pulls it within 5 minutes and the app applies migrations when it starts.

- Anywhere (Tailscale): **https://trove.<your-tailnet>.ts.net**
- Home network: **http://<nas-ip>:8784**

Setup, updating, backups and logs: [deploy/synology/README.md](deploy/synology/README.md).

# syntax=docker/dockerfile:1
# Built by GitHub Actions (.github/workflows/image.yml) and pulled by the NAS.
# Debian/glibc base (not alpine/musl): onnxruntime-node + @huggingface/transformers
# ship glibc-only prebuilds, so the AI features (background removal, LaMa inpainting)
# only load on glibc.
FROM node:24-slim AS base

# Dependencies: the slowest layer, so it only depends on the lockfile (+ the Prisma
# schema, for the postinstall `prisma generate`) and stays cached across commits.
FROM base AS deps
WORKDIR /app
# Don't pull Playwright browsers during `npm ci`; they're only needed for e2e.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
# Toolchain so any native dep without a prebuilt binary for this Node ABI can compile.
# (Only in this intermediate stage, never in the final runner image.)
RUN apt-get update && apt-get install -y --no-install-recommends \
	python3 make g++ ca-certificates \
	&& rm -rf /var/lib/apt/lists/*
# .npmrc carries legacy-peer-deps=true (react-day-picker / zod peer ranges).
COPY package.json package-lock.json .npmrc prisma.config.ts ./
COPY prisma ./prisma/
# `prisma generate` resolves env('DATABASE_URL') but never connects at build time.
ARG DATABASE_URL=file:/tmp/build.db
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund


FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ARG DATABASE_URL=file:/tmp/build.db
# CI sets SKIP_TYPECHECK=1 so the image build skips `tsc` (typecheck locally instead).
ARG SKIP_TYPECHECK
RUN --mount=type=cache,target=/app/.next/cache npm run build


FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# The standalone server binds to $HOSTNAME, which Docker sets to the container id.
ENV HOSTNAME=0.0.0.0
# All persistent data: the SQLite file and the images folder, one mounted directory.
ENV DATABASE_URL=file:/app/data/trove.db
ENV IMAGES_DIR=/app/data/images
# Model weights cache (mounted as a volume in prod so they survive redeploys).
ENV LAMA_CACHE_DIR=/app/.cache/lama
ENV HF_HOME=/app/.cache/huggingface

RUN groupadd --system --gid 1001 nodejs \
	&& useradd --system --uid 1001 --gid nodejs nextjs \
	&& mkdir -p /app/.next /app/.cache /app/data \
	&& chown -R nextjs:nodejs /app/.next /app/.cache /app/data

COPY --from=builder /app/public ./public
# Standalone output (https://nextjs.org/docs/app/api-reference/config/next-config-js/output)
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# Applied at startup by src/instrumentation-node.ts.
COPY --from=builder /app/prisma/migrations ./prisma/migrations

# The commit this image was built from (served at /api/version).
ARG GIT_SHA=dev
ENV GIT_SHA=$GIT_SHA

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]

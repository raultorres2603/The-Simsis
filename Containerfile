# Pinned application image for web, API, game-server, check, and smoke.
# Source and dependencies are baked in; host edits require a rebuild.
#
# Debian slim is used instead of Alpine because Cloudflare's `workerd` binary
# (required by `wrangler dev`) is glibc-only; Alpine's musl/gcompat cannot run
# it. The Node version stays pinned to 24.23.0.
FROM node:24.23.0-bookworm-slim

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    COREPACK_HOME=/usr/local/share/corepack

# wget backs the Compose HTTP healthchecks; ca-certificates keeps Corepack and
# pnpm registry access working.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates wget \
    && rm -rf /var/lib/apt/lists/*

# Corepack provides pnpm 12.26.0 for root during dependency installation and
# for the non-root node user at runtime. The shared Corepack home is readable
# and writable by node so the shim does not try to bootstrap at runtime.
RUN corepack enable \
    && corepack prepare pnpm@12.26.0 --activate \
    && chmod -R a+rwX "$COREPACK_HOME"

WORKDIR /app

# Dependency layer: manifests and workspace configuration only. Application
# source is copied after install so ordinary source edits do not invalidate it.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY tsconfig.base.json turbo.json eslint.config.mjs .prettierrc.json .prettierignore ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/game-server/package.json apps/game-server/package.json
COPY packages/game-config/package.json packages/game-config/package.json
COPY packages/game-types/package.json packages/game-types/package.json
COPY packages/validation/package.json packages/validation/package.json

RUN pnpm install --frozen-lockfile

COPY . .

RUN chown -R node:node /app

USER node

EXPOSE 5173 8787 8788

CMD ["pnpm", "dev"]

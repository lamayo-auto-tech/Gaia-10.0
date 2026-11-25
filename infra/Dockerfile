# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c AS patched-node
# Keep the upstream base digest pinned while applying available Debian updates.
# Scan the resulting immutable image before promotion.
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

FROM patched-node AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json
RUN --mount=type=secret,id=proxy_ca \
    if [ -s /run/secrets/proxy_ca ]; then NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca npm ci --no-audit --no-fund; else npm ci --no-audit --no-fund; fi
COPY tsconfig.json vite.config.ts ./
COPY server server
COPY client client
COPY shared shared
COPY db db
COPY scripts scripts
RUN npm run build

FROM patched-node AS api
WORKDIR /app
ENV NODE_ENV=production
COPY --chown=node:node package.json package-lock.json .npmrc ./
COPY --chown=node:node client/package.json client/package.json
COPY --chown=node:node server/package.json server/package.json
RUN --mount=type=secret,id=proxy_ca \
    if [ -s /run/secrets/proxy_ca ]; then NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca npm ci --omit=dev --no-audit --no-fund; else npm ci --omit=dev --no-audit --no-fund; fi
COPY --from=build --chown=node:node /app/server/dist server/dist
COPY --from=build --chown=node:node /app/shared shared
COPY --from=build --chown=node:node /app/db db
COPY --from=build --chown=node:node /app/scripts scripts
USER node
CMD ["node", "server/dist/entrypoints/api.js"]

FROM api AS web
COPY --from=build --chown=node:node /app/dist/public dist/public
COPY --chown=node:node infra/aws/migrate.mjs infra/aws/migrate.mjs
COPY --chown=node:node infra/aws/rds-ca.pem infra/aws/rds-ca.pem
EXPOSE 3001
CMD ["node", "server/dist/entrypoints/web.js"]

FROM caddy:2-alpine@sha256:70b3180738b46cd88e49b300d790ae448a0aca3f58edef0f000bb57d619a9ab3 AS caddy
FROM patched-node AS frontend
ENV XDG_CONFIG_HOME=/config XDG_DATA_HOME=/data
RUN mkdir -p /data/caddy /config/caddy && chown -R node:node /data /config
COPY --from=caddy /usr/bin/caddy /usr/bin/caddy
COPY --from=build --chown=1000:1000 /app/dist/public /srv
COPY --chown=1000:1000 infra/Caddyfile /etc/caddy/Caddyfile
USER 1000:1000
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]

FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
ENV DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN NODE_OPTIONS=--max-old-space-size=1024 npm run build && npm prune --omit=dev

FROM base AS runtime
ENV NODE_ENV=production PORT=3000 SYSTEM_SETTINGS_FILE=/app/state/system-settings.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --chown=node:node package.json ./
COPY --chown=node:node src/config/system-settings.json ./default-system-settings.json
COPY --chown=node:node --chmod=755 docker-entrypoint.sh /usr/local/bin/soes-entrypoint
RUN mkdir -p state uploads storage && chown -R node:node state uploads storage
USER node
EXPOSE 3000
ENTRYPOINT ["soes-entrypoint"]
CMD ["node", "dist/server.js"]

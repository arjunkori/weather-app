# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Base image: Node 22 (Debian slim) + OpenSSL, which Prisma requires at runtime.
# ---------------------------------------------------------------------------
FROM node:22-slim AS base
WORKDIR /app
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

# ---------------------------------------------------------------------------
# deps: install node modules and generate the Prisma client.
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate

# ---------------------------------------------------------------------------
# build: compile TypeScript to dist/.
# ---------------------------------------------------------------------------
FROM deps AS build
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---------------------------------------------------------------------------
# runner: minimal runtime image.
# node_modules is copied from the build stage so it already contains the
# generated Prisma client and the Prisma CLI (used for `migrate deploy`).
# ---------------------------------------------------------------------------
FROM base AS runner
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh
USER node
EXPOSE 4000
ENTRYPOINT ["./docker-entrypoint.sh"]

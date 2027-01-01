# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
WORKDIR /app
RUN apt-get update -y \
	&& apt-get install -y --no-install-recommends openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

# 1. Full dependencies (for build and migrations)
FROM base AS deps
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm \
	npm ci --no-audit --no-fund

# 2. Generate Prisma Client and compile NestJS app
FROM deps AS builder
COPY tsconfig.json tsconfig.build.json nest-cli.json prisma.config.ts ./
COPY prisma ./prisma
RUN DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy" ./node_modules/.bin/prisma generate
COPY src ./src
RUN npm run build

# 3. Migration runner (uses exact prisma CLI from package-lock.json)
FROM deps AS migrator
ENV NODE_ENV=production
COPY prisma.config.ts ./
COPY prisma ./prisma
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

# 4. Production dependencies only (pruned from deps, avoids second npm ci)
FROM deps AS prod-deps
RUN npm prune --omit=dev

# 5. Final lean production image
FROM base AS runner
ENV NODE_ENV=production
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./

USER node
EXPOSE 3000
CMD ["node", "dist/src/main.js"]

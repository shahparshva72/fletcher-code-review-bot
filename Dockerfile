# ── Build stage ────────────────────────────────────────────────────────
FROM node:22-slim AS build

WORKDIR /app

# Enable pnpm via corepack.
RUN corepack enable

# Install dependencies (cached unless manifest changes).
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Build the TypeScript sources.
COPY tsconfig.json ./
COPY src ./src
RUN pnpm build

# Prune to production dependencies only.
RUN pnpm prune --prod

# ── Runtime stage ──────────────────────────────────────────────────────
FROM node:22-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
# Bind to all interfaces. Probot defaults to "localhost" (127.0.0.1), which makes
# Cloud Run / container health probes fail with "container failed to become healthy".
ENV HOST=0.0.0.0

# The persona file is read at runtime; ship it alongside the build.
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY .agents ./.agents
COPY app.yml ./

EXPOSE 8080

# Cloud Run sets PORT=8080. Local Docker can override: docker run -e PORT=3000 -p 3000:3000 ...
CMD ["node", "dist/server.js"]

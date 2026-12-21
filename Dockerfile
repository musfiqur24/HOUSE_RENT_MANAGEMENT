# syntax=docker/dockerfile:1

FROM node:22-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
# Install dependencies (including dev deps needed for build).
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Next.js reads env at build/prerender time for some paths; provide safe defaults.
# Real secrets must be supplied at runtime.
ENV NODE_ENV=production \
    MONGODB_URI=mongodb://localhost:27017/home_rental?replicaSet=rs0 \
    AUTH_SECRET=dev-secret-change-me-please-123456 \
    APP_URL=http://localhost:3000 \
    SMS_PROVIDER=mock \
    PAYMENT_PROVIDER=mock

RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

# Standalone output is not configured; run the standard Next.js production server.
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/package-lock.json ./package-lock.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/src ./src

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

CMD ["npm", "run", "start"]

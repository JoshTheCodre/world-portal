# syntax=docker/dockerfile:1

# Next.js 16 standalone build. Build context is this directory
# (world-portal-frontend), not the repo root.
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
RUN corepack enable
WORKDIR /app
# husky's `prepare` script has no .git to hook into inside the image.
ENV HUSKY=0 NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time, so
# they have to arrive as build args — setting them at runtime does nothing.
# Every key in clientSchema (src/config/env.ts) must be listed here; a unit
# test (src/config/__tests__/dockerfile.test.ts) fails when one is missing.
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_GA_ID
ARG NEXT_PUBLIC_WORLDSPACE_URL
# "true" opens flight booking (ADR 0018); unset or "false" keeps it "coming soon".
ARG NEXT_PUBLIC_FLIGHTS_ENABLED
# WorldStreet sign-in (shared Clerk instance). CLERK_SECRET_KEY is runtime-only.
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_CLERK_SIGN_IN_URL
ARG NEXT_PUBLIC_CLERK_SIGN_UP_URL
ARG NEXT_PUBLIC_WORLDSTREET_URL
# Where flights' "Add money" opens; unset means the WorldStreet dashboard.
ARG NEXT_PUBLIC_WORLDSTREET_TOPUP_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID \
    NEXT_PUBLIC_WORLDSPACE_URL=$NEXT_PUBLIC_WORLDSPACE_URL \
    NEXT_PUBLIC_FLIGHTS_ENABLED=$NEXT_PUBLIC_FLIGHTS_ENABLED \
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=$NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY \
    NEXT_PUBLIC_CLERK_SIGN_IN_URL=$NEXT_PUBLIC_CLERK_SIGN_IN_URL \
    NEXT_PUBLIC_CLERK_SIGN_UP_URL=$NEXT_PUBLIC_CLERK_SIGN_UP_URL \
    NEXT_PUBLIC_WORLDSTREET_URL=$NEXT_PUBLIC_WORLDSTREET_URL \
    NEXT_PUBLIC_WORLDSTREET_TOPUP_URL=$NEXT_PUBLIC_WORLDSTREET_TOPUP_URL
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]

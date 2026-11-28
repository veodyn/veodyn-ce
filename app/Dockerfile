FROM node:24-alpine AS deps
RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM node:24-alpine AS builder
RUN corepack enable && corepack prepare pnpm@9 --activate
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_REDASH_URL=1
ENV NEXT_PUBLIC_REDASH_URL=$NEXT_PUBLIC_REDASH_URL
ARG NEXT_PUBLIC_DEMO_PACK=neutral
ENV NEXT_PUBLIC_DEMO_PACK=$NEXT_PUBLIC_DEMO_PACK
ARG NEXT_PUBLIC_VEODYN_PLUGINS=
ENV NEXT_PUBLIC_VEODYN_PLUGINS=$NEXT_PUBLIC_VEODYN_PLUGINS
ARG NEXT_PUBLIC_LANDING_PATH=
ENV NEXT_PUBLIC_LANDING_PATH=$NEXT_PUBLIC_LANDING_PATH
RUN pnpm build
RUN node packages/viz/scripts/pack-embed.mjs

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]

# Production Multi-Stage Dockerfile for External Hosting (Cloud Run / VPS / Railway / Fly.io + Cloudflare)
FROM node:22-slim AS builder

WORKDIR /app

# Install dependencies cleanly
COPY package.json package-lock.json* .npmrc* ./
RUN npm install --legacy-peer-deps

# Copy application source
COPY . .

# Optional build-time public Vite env vars (leave empty for same-origin Cloudflare Reverse Proxy)
ARG VITE_API_BASE_URL=""
ARG VITE_PUBLIC_APP_URL=""
ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_ANON_KEY=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_PUBLIC_APP_URL=$VITE_PUBLIC_APP_URL
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL
ENV VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY

# Build production frontend bundle into /app/dist
RUN npm run build

# Runtime Stage
FROM node:22-slim AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/server ./server
COPY --from=builder /app/src ./src
COPY --from=builder /app/supabase-config.json ./supabase-config.json
COPY --from=builder /app/index.html ./index.html
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["npm", "run", "start"]

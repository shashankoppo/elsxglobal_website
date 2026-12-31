# ================================================================
# ELSxGlobal / VaultHost — Production Dockerfile
# Base: node:22-slim (Debian Bookworm)
#   • Native @next/swc-linux-x64-gnu binary support for Next 13.5.x
#   • node:sqlite is available natively on Node 22 for the D1 runtime
#   • Fast builds with native glibc and no WASM fallback
#   • Includes devDependencies (Tailwind, PostCSS, Autoprefixer) for build
# ================================================================

# ── Stage 1: Build ───────────────────────────────────────────────
FROM node:22-slim AS builder

WORKDIR /app

# Build arguments with production/placeholder fallbacks for Next.js build-time prerendering
ARG NEXT_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder
ARG NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_placeholder
ARG NEXT_PUBLIC_SITE_URL=https://elsxglobal.com

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_RAZORPAY_KEY_ID=$NEXT_PUBLIC_RAZORPAY_KEY_ID
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS="--max-old-space-size=4096"

# Workspaces: npm ci needs root lockfile + every workspace package.json before install.
COPY package.json package-lock.json ./
COPY packages/contracts/package.json ./packages/contracts/package.json
COPY packages/platform-kit/package.json ./packages/platform-kit/package.json
# Lockfile-faithful install (must match CI). If this fails, regenerate lockfile
# inside the same Node image tag: docker run --rm -v "$PWD":/app -w /app node:22-slim npm install --package-lock-only
RUN npm ci --include=dev

# Copy workspace sources before build (transpilePackages + plain-Node dist)
COPY packages ./packages
# W1.1: emit CJS+ESM dist so @vaulthost/contracts loads under plain Node
RUN npm run build -w @vaulthost/contracts && npm run schema:check -w @vaulthost/contracts

# Copy application source (.dockerignore filters out unnecessary files)
COPY . .

# Secrets hygiene: never ship .env copies (also listed in .dockerignore)
RUN rm -f .env .env.local .env.production .env.development \
  packages/*/.env packages/*/.env.production 2>/dev/null || true

# Build Next.js application in production mode
ENV NODE_ENV=production
RUN node tools/build-sdk-package.mjs && npm run build

# ── Stage 2: Serve ───────────────────────────────────────────────
FROM node:22-slim AS runner

WORKDIR /app

# Do NOT apt-get install curl here.
# Coolify builds intermittently fail with "Could not resolve 'deb.debian.org'"
# during runner package installs. Healthchecks use Node (already in the image).

ENV NODE_ENV=production
ENV PORT=80
ENV HOSTNAME="0.0.0.0"
ENV NEXT_TELEMETRY_DISABLED=1

# Copy compiled output and runtime assets
COPY --from=builder /app/next.config.js ./
COPY --from=builder /app/public         ./public
COPY --from=builder /app/.next          ./.next
COPY --from=builder /app/node_modules   ./node_modules
COPY --from=builder /app/package.json   ./package.json
# Workspace packages — node_modules/@vaulthost/* are symlinks into packages/
COPY --from=builder /app/packages       ./packages
COPY --from=builder /app/lib            ./lib
COPY --from=builder /app/supabase       ./supabase
COPY --from=builder /app/scripts        ./scripts
# Secrets hygiene in runner (builder already strips; belt-and-suspenders)
RUN rm -f .env .env.local .env.production .env.development \
  packages/*/.env packages/*/.env.production 2>/dev/null || true

# Make startup entrypoint executable
RUN chmod +x /app/scripts/entrypoint.sh

EXPOSE 80

CMD ["/app/scripts/entrypoint.sh"]

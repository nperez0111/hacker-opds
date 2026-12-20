# syntax=docker/dockerfile:1

# hacker-opds container image.
#
# Build on Bun Alpine. Both the standalone AOT and regular Bun targets
# use a shell-free musl filesystem.

FROM oven/bun:1-alpine AS base

# ---------------------------------------------------------------------------
# deps - resolve node_modules for the target platform.
# ---------------------------------------------------------------------------
# Separate from `build` so a source-only change reuses this layer. The lockfile
# pins a platform-specific @resvg optional dependency per architecture, so this
# stage genuinely differs between linux/amd64 and linux/arm64 and cannot be
# shared across them.
FROM base AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production

# ---------------------------------------------------------------------------
# build - vite/nitro bundle.
# ---------------------------------------------------------------------------
FROM deps AS build
COPY . .
RUN bun run build

# Nitro traces both libc variants on Linux. The final image uses musl on
# both amd64 and arm64. Check the remaining addon before shipping it.
RUN rm -rf .output/server/node_modules/@resvg/resvg-js-linux-*-gnu \
    && cd .output/server \
    && bun -e 'new (require("@resvg/resvg-js").Resvg)(`<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>`).render()'

# Compile in isolation: otherwise resolution can walk back up to /app/node_modules
# and embed the glibc addon alongside the musl one.
FROM base AS compile
WORKDIR /app
COPY --from=build /app/.output/server ./.output/server
COPY scripts/reader.mjs scripts/compile-server.ts ./scripts/
RUN bun scripts/compile-server.ts

# ---------------------------------------------------------------------------
# runtime files - assemble a minimal musl root filesystem
# ---------------------------------------------------------------------------
FROM base AS runtime-files
RUN apk add --no-cache ca-certificates tzdata \
    && mkdir -p /rootfs/lib /rootfs/usr/lib /rootfs/usr/local/bin \
        /rootfs/usr/share /rootfs/etc/ssl /rootfs/data /rootfs/tmp /rootfs/home/bun \
    && cp -a /lib/ld-musl-*.so.1 /lib/libc.musl-*.so.1 /rootfs/lib/ \
    && cp -L /usr/lib/libstdc++.so.6 /rootfs/usr/lib/libstdc++.so.6 \
    && cp -L /usr/lib/libgcc_s.so.1 /rootfs/usr/lib/libgcc_s.so.1 \
    && cp /etc/ssl/cert.pem /rootfs/etc/ssl/cert.pem \
    && cp -a /usr/share/zoneinfo /rootfs/usr/share/ \
    && grep '^bun:' /etc/passwd > /rootfs/etc/passwd \
    && grep '^bun:' /etc/group > /rootfs/etc/group \
    && chown bun:bun /rootfs/data /rootfs/home/bun \
    && chmod 1777 /rootfs/tmp

FROM scratch AS runtime-base
COPY --from=runtime-files /rootfs /
WORKDIR /app

# Baked at build time by the workflow. src/health.ts prefers this over shelling
# out to git, which is the point - there is no git in this image.
ARG GIT_SHA=""
ENV GIT_SHA=${GIT_SHA}

ENV NODE_ENV=production \
    PATH=/usr/local/bin \
    HOME=/home/bun \
    USER=bun \
    PORT=3000 \
    DATA_DIR=/data \
    TZ=Europe/Amsterdam \
    LOG_LEVEL=info \
    LOG_PRETTY=false

# PUBLIC_BASE_URL is intentionally unset. Leaving it empty makes the OPDS and
# RSS feeds derive their absolute URLs from the incoming request, which is what
# you want behind a reverse proxy whose hostname this image cannot know. Set it
# explicitly only if the proxy rewrites Host.

# The database, EPUB blobs, cached images and unpacked fonts all live here. A
# container without this mounted keeps a 90-day archive on its writable layer
# and loses it on the next redeploy - see docker-compose.yml for a named volume.
#
VOLUME ["/data"]

USER bun
EXPOSE 3000

# /healthz always answers 200 by design (a degraded report is more useful than
# an error page), so liveness alone would never fail. Parsing for status "ok"
# makes this catch the case a restart can actually fix: DATA_DIR unreadable.
# Opt in with --target aot. No Bun CLI, JS build or node_modules in this image.
FROM runtime-base AS aot
COPY --from=compile /app/.output/reader /usr/local/bin/reader
HEALTHCHECK --interval=60s --timeout=10s --start-period=15s --retries=3 \
    CMD ["reader", "health"]
CMD ["reader"]

# Default until Bun's ahead-of-time compiler stabilizes.
FROM runtime-base AS runtime
COPY --from=base /usr/local/bin/bun /usr/local/bin/bun
COPY --from=build /app/.output ./.output
HEALTHCHECK --interval=60s --timeout=10s --start-period=15s --retries=3 \
    CMD ["bun", "-e", "const r=await fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz');const b=await r.json();process.exit(b.status==='ok'?0:1)"]
CMD ["bun", "run", "/app/.output/server/index.mjs"]

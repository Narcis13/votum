# syntax=docker/dockerfile:1
# DeAcord — imagine de producție (Next.js standalone + SQLite pe volum)

FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# URL-ul public e inclus în bundle-ul client la build.
ARG NEXT_PUBLIC_APP_URL=https://deacord.eu
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
RUN npm run build

FROM node:24-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DEACORD_DATA_DIR=/data \
    DEACORD_MIGRATIONS_DIR=/app/drizzle \
    HOME=/tmp
# LibreOffice convertește Word/Excel în PDF. Dezactivează cu --build-arg WITH_OFFICE=0
# pentru o imagine mult mai mică (rămân PDF + imagini).
ARG WITH_OFFICE=1
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates tini \
  && if [ "$WITH_OFFICE" = "1" ]; then \
       apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc fonts-dejavu fonts-liberation; \
     fi \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data && chown node:node /data

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/drizzle ./drizzle

USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["tini", "--"]
CMD ["node", "server.js"]

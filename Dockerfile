# Etapa 1: compilar frontend React/Vite para la Pi (conectado a /api/*)
FROM node:22-bookworm-slim AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
ENV VITE_STATIC_MODE=false
ENV VITE_BASE_PATH=/
RUN npm run build

# Etapa 2: compilar backend TypeScript y better-sqlite3 nativo (ARM64)
FROM node:22-bookworm-slim AS server-builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN npx tsc && cp src/db/schema.sql dist/db/schema.sql && npm prune --omit=dev

# Etapa 3: imagen final ligera
FROM node:22-bookworm-slim AS runner
ENV NODE_ENV=production
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl ffmpeg && rm -rf /var/lib/apt/lists/*

# tsx global para ejecutar scripts de ingesta/migración cuando haga falta
RUN npm install -g tsx

COPY package.json ./
COPY --from=server-builder /app/server/package*.json ./server/
COPY --from=server-builder /app/server/node_modules ./server/node_modules
COPY --from=server-builder /app/server/dist ./server/dist
COPY server/src ./server/src
COPY server/scripts ./server/scripts
COPY server/tsconfig.json ./server/tsconfig.json

COPY --from=client-builder /app/client/dist ./client/dist
COPY client/public/data/examenes ./client/public/data/examenes

RUN mkdir -p /app/data/db /app/data/audio /app/data/uploads /app/models
WORKDIR /app/server

EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://localhost:3001/api/health || exit 1

CMD ["node", "dist/index.js"]
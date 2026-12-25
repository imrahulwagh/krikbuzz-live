FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN npm ci && npx prisma generate && npm run build
USER node
EXPOSE 3000
CMD ["sh","-c","node --import tsx scripts/migrate.ts && exec node --import tsx apps/server/src/index.ts"]

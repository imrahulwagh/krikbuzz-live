ALTER TABLE "Ball" ADD COLUMN "source" TEXT, ADD COLUMN "summary" JSONB;
CREATE INDEX "latest_summary" ON "Ball" ("matchId", "seq" DESC) WHERE "summary" IS NOT NULL;

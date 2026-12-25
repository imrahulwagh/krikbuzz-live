import { PrismaClient } from "@prisma/client";
import { currentHistory, expectedHistory, type Migration } from "./history";
import { spawnSync } from "node:child_process";
import { migrationUrl } from "./migration-url";

const original = process.env.DATABASE_URL;
if (!original) throw new Error("Missing DATABASE_URL");
const direct = migrationUrl(original);
if (direct !== original)
  console.log("Using direct Neon connection for migrations");
const db = new PrismaClient({ datasourceUrl: direct });
async function alreadyApplied() {
  try {
    const rows = await db.$queryRaw<Migration[]>`
      SELECT migration_name, checksum,
        (finished_at IS NOT NULL AND rolled_back_at IS NULL) AS complete
      FROM "_prisma_migrations"`;
    return currentHistory(expectedHistory(), rows);
  } catch {
    // An empty database has no migration history. Prisma handles initialization.
    return false;
  } finally {
    await db.$disconnect();
  }
}

if (await alreadyApplied()) {
  console.log("All migration names, checksums and completion states verified");
} else {
  const result = spawnSync("node_modules/.bin/prisma", ["migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: direct },
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
}

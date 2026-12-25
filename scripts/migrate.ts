import { spawnSync } from "node:child_process";
import { migrationUrl } from "./migration-url";

const original = process.env.DATABASE_URL;
if (!original) throw new Error("Missing DATABASE_URL");
const direct = migrationUrl(original);
if (direct !== original) console.log("Using direct Neon connection for migrations");
const result = spawnSync("node_modules/.bin/prisma", ["migrate", "deploy"], {
  env: { ...process.env, DATABASE_URL: direct },
  stdio: "inherit",
});
process.exitCode = result.status ?? 1;

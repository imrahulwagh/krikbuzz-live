import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

export type Migration = {
  migration_name: string;
  checksum: string;
  complete: boolean;
};

export function expectedHistory() {
  return readdirSync("prisma/migrations", { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => ({
      migration_name: name,
      checksum: createHash("sha256")
        .update(readFileSync(`prisma/migrations/${name}/migration.sql`))
        .digest("hex"),
      complete: true,
    }));
}

export function currentHistory(expected: Migration[], rows: Migration[]) {
  const applied = new Map(rows.map((row) => [row.migration_name, row]));
  return (
    expected.length > 0 &&
    rows.length === expected.length &&
    applied.size === rows.length &&
    expected.every((file) => {
      const row = applied.get(file.migration_name);
      return row?.complete && row.checksum === file.checksum;
    })
  );
}

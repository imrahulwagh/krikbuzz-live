import { expect, test } from "vitest";
import { migrationUrl } from "../scripts/migration-url";

test("only the Neon endpoint changes for migrations", () => {
  const host = "ep-example-123-pooler.c-7.ap-southeast-1.aws.neon.tech";
  const value = `postgresql://role:p%40ss-pooler.x@${host}:5432/db?sslmode=require&channel_binding=require`;
  const direct = value.replace("123-pooler.", "123.");
  expect(migrationUrl(value)).toBe(direct);
  expect(migrationUrl(direct)).toBe(direct);
  const other = value.replace(host, host + ".example.org");
  expect(migrationUrl(other)).toBe(other);
});
test("reject invalid input without printing credentials", () => {
  expect(() => migrationUrl("secret")).toThrow(/^Invalid migration database URL$/);
});

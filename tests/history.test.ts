import { expect, test } from "vitest";
import { currentHistory, expectedHistory } from "../scripts/history";

test("only a completed, exact migration history permits a read-only startup", () => {
  const files = expectedHistory();
  expect(files.length).toBeGreaterThanOrEqual(2);
  expect(files[0].checksum).toMatch(/^[a-f0-9]{64}$/);
  expect(currentHistory(files, [...files].reverse())).toBe(true);
  for (const rows of [
    [],
    files.slice(1),
    [...files, files[0]],
    [files[1], ...files.slice(1)],
    [{ ...files[0], checksum: "changed" }, ...files.slice(1)],
    [{ ...files[0], complete: false }, ...files.slice(1)],
    [{ ...files[0], migration_name: "other" }, ...files.slice(1)],
  ])
    expect(currentHistory(files, rows)).toBe(false);
  expect(currentHistory([], [])).toBe(false);
});

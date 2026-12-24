import { expect, test, vi } from "vitest";
import { deliver, initial } from "../packages/cricket-engine";
const stub = vi.hoisted(() => ({
  publish: vi.fn(),
  warn: vi.fn(),
  update: vi.fn(),
}));
vi.mock("../apps/server/src/auth", () => ({
  db: {
    ball: {
      update: stub.update,
      findMany: async () => [{ seq: 1, data: deliver(initial(), "4").data }],
    },
  },
  cache: { publish: stub.publish },
  log: { warn: stub.warn },
  requireUser: vi.fn(),
}));
import { schedule } from "../apps/server/src/assistant";
test("a failed commentary publication does not suppress the innings summary", async () => {
  vi.stubEnv("AI_URL", "");
  try {
    stub.publish.mockRejectedValueOnce(new Error("private connection details"));
    schedule(1, { ...deliver(initial(), "4").data, ended: true });
    await vi.waitFor(() => expect(stub.publish).toHaveBeenCalledTimes(2));
    expect(stub.warn).toHaveBeenCalledWith(
      expect.objectContaining({ seq: 1, kind: "commentary", stage: "publish" }),
      "Insight update unavailable",
    );
    expect(JSON.stringify(stub.warn.mock.calls)).not.toContain("private");
    expect(
      JSON.parse(stub.publish.mock.calls[1][1]).summary.highlights,
    ).toHaveLength(3);
  } finally {
    vi.unstubAllEnvs();
  }
});

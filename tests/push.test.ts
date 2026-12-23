vi.mock("web-push", { spy: true });
import { test, expect, vi } from "vitest";
import * as push from "web-push";
import { deliver, initial } from "../packages/cricket-engine";
vi.mock("../apps/server/src/auth", () => ({
  log: { warn: vi.fn() },
  requireUser: vi.fn(),
  cache: {
    async *scanIterator() {
      yield ["a", "b"];
    },
    mGet: async () => [JSON.stringify(sub), JSON.stringify(sub)],
  },
}));
const sub = {
  endpoint: "https://fcm.googleapis.com/fcm/send/demo",
  keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) },
};
test("only a wicket creates an alert and duplicate subscriptions receive a single send", async () => {
  const keys = push.generateVAPIDKeys();
  vi.stubEnv("VAPID_PUBLIC_KEY", keys.publicKey);
  vi.stubEnv("VAPID_PRIVATE_KEY", keys.privateKey);
  const send = vi
    .spyOn(push, "sendNotification")
    .mockResolvedValue({ statusCode: 201, body: "", headers: {} });
  try {
    const { notifyWicket, subscription } =
      await import("../apps/server/src/push");
    for (const endpoint of [
      "https://localhost/test",
      "https://fcm.googleapis.com.example.org/test",
      "http://fcm.googleapis.com/test",
    ])
      expect(subscription.safeParse({ ...sub, endpoint }).success).toBe(false);
    await notifyWicket(1, deliver(initial(), "4").data);
    expect(send).not.toHaveBeenCalled();
    await notifyWicket(2, deliver(initial(), "W").data);
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(send.mock.calls[0][1]))).toEqual({
      seq: 2,
      body: "A. Sharma out · Mumbai Waves 0/1 (0.1 ov)",
    });
  } finally {
    send.mockRestore();
    vi.unstubAllEnvs();
  }
});

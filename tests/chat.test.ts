import { test, expect, vi, afterEach } from "vitest";
import { allowed, blocked } from "../apps/server/src/moderation";
afterEach(() => {
  vi.unstubAllEnvs();
});
test("local filters handle common obfuscations and cricket criticism", () => {
  expect(
    ["you idiot", "f.u.c.k", "chutiya", "k1ll yourself"].every(blocked),
  ).toBe(true);
  expect(blocked("Awful bowling, what a poor over")).toBe(false);
});
test("model decisions and malformed responses", async () => {
  vi.stubEnv("MODERATION_URL", "http://localhost/mock");
  vi.stubEnv("MODERATION_MODEL", "test");
  const mock = (content: string) => async () =>
    Response.json({ choices: [{ message: { content } }] });
  expect(await allowed("Nice", mock('{"allow":true}'))).toBe(true);
  expect(await allowed("Bad", mock('{"allow":false}'))).toBe(false);
  await expect(allowed("Bad", mock("unknown"))).rejects.toThrow();
});
test("missing production provider fails closed", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("MODERATION_URL", "");
  await expect(allowed("Nice")).rejects.toThrow();
});

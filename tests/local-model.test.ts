import { test, expect, vi, afterEach } from "vitest";
import { localURL, useLocalModel } from "../apps/server/src/local-model";
import { commentary } from "../apps/server/src/insights";
import { allowed } from "../apps/server/src/moderation";
import { initial, deliver } from "../packages/cricket-engine";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("local mode keeps credentials out and renders only verified facts", async () => {
  for (const name of ["AI", "MODERATION"])
    for (const key of ["KEY", "URL", "MODEL"])
      vi.stubEnv(name + "_" + key, "remote-secret");
  useLocalModel();
  const mock = vi.fn(async (url: string, opts: RequestInit) => {
    expect(url).toBe(localURL);
    expect(JSON.stringify(opts)).not.toContain("remote-secret");
    const body = JSON.parse(String(opts.body));
    expect(body.response_format.type).toBe("json_object");
    const content = body.messages[0].content.includes("commentary")
      ? '{"index":0,"score":999}'
      : '{"allow":false}';
    return Response.json({ choices: [{ message: { content } }] });
  });
  vi.stubGlobal("fetch", mock);
  const b = deliver(initial(), "6").data;
  expect(await commentary(b)).toEqual({
    source: "model",
    commentary: "Six! Mumbai Waves reach 6/0.",
  });
  expect(await allowed("Unwelcome fan")).toBe(false);
  expect(mock).toHaveBeenCalledTimes(2);
  expect((await commentary(b, async () => ({ index: 99 }))).source).toBe(
    "rules",
  );
});

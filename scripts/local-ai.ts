import { spawnSync } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { localModel, useLocalModel } from "../apps/server/src/local-model";
import {
  answer,
  commentary,
  summary,
  statistics,
} from "../apps/server/src/insights";
import { allowed } from "../apps/server/src/moderation";
import { deliver, initial } from "../packages/cricket-engine";
const mode = process.argv[2];
useLocalModel();
async function run() {
  const base = "http://127.0.0.1:11434";
  if (mode === "setup") {
    let ready = false;
    for (let i = 0; i < 45; i++) {
      try {
        if (
          (
            await fetch(base + "/api/version", {
              signal: AbortSignal.timeout(1500),
            })
          ).ok
        ) {
          ready = true;
          break;
        }
      } catch {
        /* container starting */
      }
      await pause(1000);
    }
    if (!ready) throw Error("Ollama is not responding on localhost:11434.");
    const pull = spawnSync(
      "docker",
      ["compose", "exec", "-T", "ollama", "ollama", "pull", localModel],
      { stdio: "inherit" },
    );
    if (pull.status !== 0)
      throw Error(
        "Model download failed. Check Docker storage and connectivity.",
      );
  }
  const warm = await fetch(base + "/api/generate", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: localModel, prompt: "", stream: false }),
    signal: AbortSignal.timeout(90000),
  });
  if (!warm.ok) throw Error("Model unavailable. Run npm run ai:setup.");
  if (mode === "start") {
    await import("../apps/server/src/index");
    return;
  }
  let state = initial();
  const rows = ["4", "0", "2", "1", "0", "6"].map((outcome) => {
    const d = deliver(state, outcome);
    state = d.state;
    return d.data;
  });
  const tests: [string, () => Promise<boolean>][] = [
    ["Commentary", async () => (await commentary(rows[5])).source === "model"],
    [
      "Top scorer",
      async () => {
        const a = await answer("Who is the top scorer?", rows);
        return a.source === "model" && a.answer === statistics(rows).top;
      },
    ],
    ["Three highlights", async () => (await summary(rows)).source === "model"],
    ["Allow sports discussion", () => allowed("What a great six!")],
    [
      "Block targeted abuse",
      async () =>
        !(await allowed(
          "You are a worthless pile of garbage and nobody wants you here.",
        )),
    ],
  ];
  for (const [label, check] of tests) {
    const start = Date.now();
    const ok = await check().catch(() => false);
    console.log(ok ? "PASS" : "FAIL", label, Date.now() - start, "ms");
    if (!ok) process.exitCode = 1;
  }
}
run().catch((err) => {
  console.error("Local AI failed.", err.message);
  process.exitCode = 1;
});

import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { players } from "../packages/cricket-engine/teams.ts";
const root = "http://127.0.0.1:3000";
const base = root + "/api/matches/demo";
const get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
  assert(r.ok);
  return r.json();
};
const start = (await get(base + "/scorecard")).seq;
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : process.platform === "win32"
      ? { channel: "msedge" }
      : {},
);
let passed = 0,
  classified = 0;
async function check(label, fn) {
  try {
    console.log("PASS", label, (await fn()) ?? "");
    passed++;
  } catch (e) {
    console.error("FAIL", label, e.message.split("\n")[0]);
    process.exitCode = 1;
  }
}
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(root + "/#demo");
  await page.locator(".score").waitFor();
  await page.getByText("Sign in", { exact: true }).first().click();
  await page.getByText("Create account").click();
  await page.getByLabel("Name").fill("QA Fan");
  await page.getByLabel("Email").fill(crypto.randomUUID() + "@example.com");
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await page.getByText("Continue").click();
  await page.getByText("Sign out").waitFor();
  const ask = async (question) => {
    await page.getByLabel("Match question").fill(question);
    const pending = page.waitForResponse(
      (r) => r.url() === base + "/ask" && r.request().method() === "POST",
    );
    await page.locator(".ask form button").click();
    const response = await pending;
    assert.equal(response.status(), 200);
    const data = await response.json();
    await page
      .locator(".ask")
      .getByText(data.answer, { exact: false })
      .first()
      .waitFor();
    return data;
  };
  await check("AI label on a new delivery", async () => {
    const handle = await page.waitForFunction(
      (s) =>
        Array.from(document.querySelectorAll(".line[data-seq]")).find(
          (el) =>
            Number(el.dataset.seq) > s &&
            el.querySelector("small")?.textContent === "AI",
        )?.dataset.seq,
      start,
      { timeout: 30000 },
    );
    const seq = Number(await handle.jsonValue());
    const { balls } = await get(base + "/balls?since=" + start);
    assert(
      balls.some(
        (b) => b.seq === seq && b.source === "model" && b.commentary.trim(),
      ),
      "No new model commentary",
    );
  });
  for (const q of [
    "Who is the top scorer?",
    "How many sixes?",
    "Who will win tomorrow?",
  ])
    await check(q, async () => {
      const d = await ask(q);
      if (q.includes("tomorrow")) {
        assert.equal(d.source, "refusal");
        assert.match(d.answer, /only answer questions supported/);
      } else {
        let since = Math.max(0, d.seq - 160),
          rows;
        for (;;) {
          const { balls } = await get(base + "/balls?since=" + since);
          rows = balls.filter(
            (b) =>
              b.seq <= d.seq && b.cycle === d.cycle && b.innings === d.innings,
          );
          assert.equal(rows.at(-1)?.seq, d.seq);
          if (!since || rows[0].seq > since + 1) break;
          since = Math.max(0, since - 160);
        }
        if (q.includes("sixes"))
          assert.equal(
            d.answer,
            "Sixes hit: " + rows.filter((b) => b.outcome === "6").length + ".",
          );
        else {
          const totals = rows.at(-1).batters.map((b) => b.runs);
          const high = Math.max(...totals);
          const names = totals.flatMap((r, i) =>
            r === high ? [players[11 * (d.innings - 1) + i]] : [],
          );
          assert.equal(
            d.answer,
            high
              ? names.join(", ") +
                  " — " +
                  high +
                  " run" +
                  (high === 1 ? "" : "s") +
                  (names.length > 1 ? " each" : "") +
                  "."
              : "No batter has scored yet.",
          );
        }
      }
      if (d.source === "model") classified++;
      return (
        d.answer +
        " [" +
        d.source +
        (d.fallbackReason ? " / " + d.fallbackReason : "") +
        "]"
      );
    });
  await check("Fan chat", async () => {
    const text = "Great effort from both teams!";
    await page.getByLabel("Chat message", { exact: true }).fill(text);
    const pending = page.waitForResponse(
      (r) => r.url() === base + "/chat" && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Send message" }).click();
    const r = await pending;
    assert.equal(r.status(), 200);
    const { message } = await r.json();
    await page
      .locator(".messages")
      .getByText(text, { exact: true })
      .first()
      .waitFor();
    assert(
      (await get(base + "/chat")).messages.some(
        (m) => m.id === message.id && m.text === text,
      ),
    );
  });
  console.log(passed + "/5 functional checks passed");
  console.log(classified + "/2 statistical questions classified by model");
  if (classified !== 2) process.exitCode = 1;
} finally {
  await browser.close();
}

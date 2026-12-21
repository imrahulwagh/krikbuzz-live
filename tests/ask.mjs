import assert from "node:assert/strict";
const root = process.env.BASE_URL || "http://127.0.0.1:3000";
const base = root + "/api/matches/demo";
const headers = { "Content-Type": "application/json" };
const post = (url, body) =>
  fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
const ask = (question) => post(base + "/ask", { question });
assert.equal((await ask("Score?")).status, 401);
const { token } = await (
  await post(root + "/api/auth/signup", {
    email: crypto.randomUUID() + "@example.com",
    name: "QA",
    password: crypto.randomUUID(),
  })
).json();
headers.Authorization = "Bearer " + token;
assert.equal((await ask(" ")).status, 400);
const { answer, seq } = await (await ask("What is the current score?")).json();
const { balls } = await (
  await fetch(base + "/balls?since=" + (seq - 1))
).json();
assert(answer.includes(balls[0].totalRuns + "/" + balls[0].wickets));
assert(balls.every((b) => b.commentary?.length > 0));
assert.equal(
  (await (await ask("Predict the next winner")).json()).source,
  "refusal",
);
assert.equal((await fetch(base + "/summary")).status, 200);
console.log("Ask, reference seq, commentary, summary route and refusal passed");

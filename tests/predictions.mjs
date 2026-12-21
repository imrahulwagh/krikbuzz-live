import assert from "node:assert/strict";
const root = process.env.BASE_URL || "http://127.0.0.1:3000";
const base = root + "/api/matches/demo";
const get = async (path, headers = {}) =>
  (await fetch(base + path, { headers })).json();
const json = { "Content-Type": "application/json" };
const signup = await fetch(root + "/api/auth/signup", {
  method: "POST",
  headers: json,
  body: JSON.stringify({
    name: "Race",
    email: crypto.randomUUID() + "@example.com",
    password: crypto.randomUUID(),
  }),
});
const { token, user } = await signup.json();
const headers = { ...json, Authorization: "Bearer " + token };
const { nextOver, state, seq } = await get("/scorecard");
assert(nextOver);
const post = async (body) =>
  (
    await fetch(base + "/predictions", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    })
  ).status;
assert.equal(await post({ ...nextOver, bucket: "other" }), 400);
assert.equal(
  await post({
    innings: state.innings,
    over: Math.max(1, nextOver.over - 1),
    cycle: state.cycle + 1,
    bucket: "0-5",
  }),
  409,
);
const results = await Promise.all(
  Array.from({ length: 8 }, () => post({ ...nextOver, bucket: "6-10" })),
);
assert.equal(results.filter((s) => s === 200).length, 1);
assert.equal(results.filter((s) => s === 409).length, 7);
console.log("Concurrent submissions passed");
for (let i = 0; i < 55; i++) {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const { balls } = await get("/balls?since=" + seq);
  const b = balls.find(
    (x) =>
      x.cycle === nextOver.cycle &&
      x.innings === nextOver.innings &&
      x.over === nextOver.over &&
      (x.complete || x.ended),
  );
  if (!b) continue;
  const points = b.overRuns >= 6 && b.overRuns <= 10 ? 10 : 3;
  const { predictions } = await get("/predictions/me", headers);
  assert.equal(predictions.length, 1);
  assert.equal(predictions[0].points, points);
  assert.equal(
    (await get("/leaderboard")).leaderboard.find((x) => x.userId === user.id)
      .points,
    points,
  );
  console.log("Leaderboard passed", points);
  process.exit(0);
}
throw Error("Target over did not finish");

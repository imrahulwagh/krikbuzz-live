import assert from "node:assert/strict";
import WebSocket from "ws";
const url = process.env.BASE_URL || "http://127.0.0.1:3000";
const peer = process.env.SECOND_BASE_URL || url;
const api = url + "/api/";
const user = {
  name: "Test",
  email: crypto.randomUUID() + "@example.com",
  password: crypto.randomUUID(),
  role: "admin",
};
async function post(path, body, status, token = "") {
  const r = await fetch(api + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, status, path);
  if (status === 200) return r.json();
}
assert.deepEqual(await (await fetch(api + "health")).json(), { status: "ok" });
const result = await post("auth/signup", user, 200);
assert.equal(result.user.role, "fan");
assert(!result.user.passwordHash);
await post("auth/signup", user, 409);
await post("auth/login", { ...user, password: "wrongpassword" }, 401);
const { token } = await post("auth/login", user, 200);
await post("matches/demo/simulate", {}, 401);
await post("matches/demo/simulate", {}, 403, token);
console.log("Auth and permissions passed");
const {
  matches: [{ seq }],
} = await (await fetch(api + "matches")).json();
const since = Math.max(0, seq - 3);
const { balls } = await (
  await fetch(api + "matches/demo/balls?since=" + since)
).json();
assert.equal(balls[0].seq, since + 1);
const timer = setTimeout(() => {
  throw Error("Missing deliveries");
}, 45000);
const latency = [];
const initialWindow = [];
const started = performance.now();
let highest = seq,
  ready = 0,
  baseline;

await Promise.all(
  Array.from(
    { length: 50 },
    (_, i) =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(
          (i % 2 ? peer : url).replace("http", "ws") +
            "/ws?matchId=demo&since=" +
            since,
        );
        let last = since,
          joined = false;
        ws.on("error", reject);
        ws.on("message", (raw) => {
          const b = JSON.parse(raw);
          if (b.type !== "ball") return;
          assert.equal(b.seq, ++last);
          const delay = Date.now() - Date.parse(b.createdAt);
          if (last > seq && last <= seq + 5) initialWindow.push(delay);
          highest = Math.max(highest, last);
          if (!joined && last >= seq && !b.replayed) {
            joined = true;
            if (++ready === 50) {
              baseline = highest;
              console.log({
                allReceivingMs: Math.round(performance.now() - started),
                baseline,
              });
            }
          }
          if (baseline === undefined || last <= baseline) return;
          assert.equal(b.replayed, false);
          latency.push(delay);
          if (last === baseline + 5) {
            ws.close();
            resolve();
          }
        });
      }),
  ),
);
clearTimeout(timer);
latency.sort((a, b) => a - b);
console.log({
  initialSamples: initialWindow.length,
  initialMaxMs: Math.max(...initialWindow),
  clients: 50,
  live: latency.length,
  minMs: latency[0],
  p95Ms: latency[237],
  maxMs: Math.max(...latency),
});
assert.equal(initialWindow.length, 250);
assert.equal(latency.length, 250);

// Reconnect the same logical viewer after other clients observed five balls.
const replay = new WebSocket(
  peer.replace("http", "ws") + "/ws?matchId=demo&since=" + baseline,
);
await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(Error("Reconnect timeout")), 10000);
  let next = baseline + 1;
  replay.on("error", reject);
  replay.on("message", (raw) => {
    const event = JSON.parse(raw);
    if (event.type !== "ball") return;
    assert.equal(event.seq, next++);
    if (event.seq === baseline + 6) {
      clearTimeout(timeout);
      replay.close();
      resolve();
    }
  });
});
console.log("Replay and live handoff passed");
assert(latency[0] >= 0, "Negative latency: check clock synchronization");
assert(Math.max(...latency) < 1000, "Live fan-out exceeded one second");

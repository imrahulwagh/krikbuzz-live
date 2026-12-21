import assert from "node:assert/strict";
import WebSocket from "ws";
import { once } from "node:events";
const url = process.env.BASE_URL || "http://127.0.0.1:3000";
const api = url + "/api/matches/demo/chat";
const headers = { "Content-Type": "application/json" };
const send = async (text) =>
  fetch(api, { method: "POST", headers, body: JSON.stringify({ text }) });
assert.equal((await send("hello")).status, 401);
const { token } = await (
  await fetch(url + "/api/auth/signup", {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "Supporter",
      email: crypto.randomUUID() + "@example.com",
      password: crypto.randomUUID(),
    }),
  })
).json();
headers.Authorization = "Bearer " + token;
assert.equal((await send("  ")).status, 400);
const {
  matches: [{ seq }],
} = await (await fetch(url + "/api/matches")).json();
const ws = new WebSocket(
  url.replace("http", "ws") + "/ws?matchId=demo&since=" + seq,
);
const received = [];
ws.on("message", (raw) => {
  const e = JSON.parse(raw);
  if (e.type === "chat") received.push(e.message);
});
await once(ws, "open");
const uid = crypto.randomUUID();
const results = await Promise.all(
  Array.from({ length: 6 }, (_, i) => send("Great over " + uid + " " + i)),
);
assert.equal(results.filter((r) => r.status === 200).length, 5);
assert.equal(results.filter((r) => r.status === 429).length, 1);
await new Promise((r) => setTimeout(r, 10200));
assert.equal((await send("you idiot " + uid)).status, 422);
assert.equal((await send("Great recovery " + uid)).status, 200);
await new Promise((r) => setTimeout(r, 300));
const mine = (rows) =>
  rows
    .filter((m) => m.text.includes(uid))
    .map((m) => m.id)
    .sort();
const ids = mine(received);
assert.equal(ids.length, 6);
assert.equal(new Set(ids).size, 6);
assert.deepEqual(ids, mine((await (await fetch(api)).json()).messages));
ws.close();
console.log(
  "Chat passed: authorization, validation, 5/10s, recovery, moderation, persistence and socket",
);

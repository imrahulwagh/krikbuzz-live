# Krikbuzz Live · 20-minute interview rehearsal

Use the demo match for the walkthrough. Keep two tabs, the repository and the terminal ready. Practice each section without reading it aloud.

## 0–2 min · Open with the problem

**English** — A fan may lose signal just before a wicket. I want them to see every missed delivery in order when they reconnect. My simulator stores each ball in PostgreSQL, then Redis distributes it to the WebSocket servers. Commentary can arrive later without delaying the score.

**Hinglish** — Network gaya toh last ball ka number browser ke paas rehta hai. Reconnect par uske baad ki saari balls order mein aati hain. AI slow ho toh bhi score update hota hai.

Show the demo badge. The matches tab uses optional external snapshots. Never present simulated deliveries as live international scores.

## 2–5 min · Explain one over

Open [the scoring function](../packages/cricket-engine/index.ts). Trace the sequence 1, wide, 4, dot, 2, wicket, 1. Seven events add nine runs and one wicket. The wide adds a run but consumes no legal ball, so six legal balls complete the over. After 4.3 overs, 27 legal balls have been bowled. At 54 runs the rate is 54 × 6 / 27 = 12.00.

**Hinglish** — 4.3 ka matlab chaar over aur teen balls. Isko decimal samajh ke divide karenge toh rate galat aayega. Wide aur no-ball pe sequence badhta hai, legal count same rehta hai.

The simulator supports simplified outcomes. It does not implement every dismissal, review, weather rule or real tournament regulation.

## 5–8 min · Demonstrate recovery

Open [the socket hub](../apps/server/src/index.ts) and [the client](../apps/web/src/main.tsx). In developer tools, inspect Network → WS → Messages. Note a sequence. Switch the tab offline, wait for several deliveries, then restore connectivity without reloading. Inspect the reconnect URL and ascending ball sequences. Ignore chat and commentary messages when counting balls.

**Hinglish** — Pehle socket register hota hai. Database ki query chal rahi ho aur nayi ball aaye toh woh buffer mein rukti hai. History bhejne ke baad duplicate hata ke live stream continue karte hain.

If an event is missing, the hub closes the socket on a subsequent sequence gap. Redis Pub/Sub cannot replay old messages. PostgreSQL provides that history. A process crash between commit and publish can delay recovery. A transactional outbox would make publication retryable.

## 8–11 min · Predictions and chat

Sign in and predict a displayed over. Show the locked choice, wait for settlement and open the leaderboard. In [predictions.ts](../apps/server/src/predictions.ts), both a prediction and a simulator tick lock the same match row. The first transaction to obtain the lock establishes the order. The server recomputes the target. A composite database key prevents duplicates even across two instances. The first wide closes the prediction window too.

For nine runs, 6–10 earns 10 points and either neighbouring bucket earns 3. For 12 runs, 0–5 earns zero. A shortened last over settles when the innings ends.

**Hinglish** — Button disable karna sirf UI ke liye hai. Actual protection database lock aur unique key se milti hai. Cycle alag hai kyunki demo repeat hota hai.

Send a normal message. Explain the [rolling Redis limit](../apps/server/src/chat.ts) and [moderator](../apps/server/src/moderation.ts). An abusive submission can consume a rate-limit slot even though it is never broadcast.

## 11–15 min · Demonstrate AI guardrails

Ask “Who is the top scorer?”, “How many sixes?” and “Who will win tomorrow?” The third question should be refused. Use the returned delivery number to explain why the live score may already have changed.

[assistant.ts](../apps/server/src/assistant.ts) captures a sequence and reads back to the current innings boundary. [insights.ts](../apps/server/src/insights.ts) validates supported English questions, compares the model classification with the rules, and computes the answer from those deliveries. The model cannot supply a replacement number. Ambiguous or unsupported questions can be refused even if a human understands them.

**Hinglish** — Model decide karta hai question kis category ka hai. Actual number stored balls se code nikalta hai. Agar model galat category de toh verified rules use hote hain. Future winner ke liye data nahi hai, isliye refusal milta hai.

Commentary is constrained to four patterns. The server inserts facts. The summary selects three distinct highlights. A rules line is available immediately, and a later model update carries the same sequence. Do not claim that every line came from an LLM. A busy local model can skip a commentary request.

## 15–18 min · What breaks at 100,000 fans?

Start with a measurable estimate. At a hypothetical 2 KB per message every two seconds, 100,000 sockets require roughly 100 MB/s of outbound payload before overhead. Measure actual frame sizes before making capacity claims. The current hub serializes separately per socket. Slow receivers consume memory. A simultaneous reconnect can multiply database reads and unbounded replay buffers.

**Hinglish** — Ek ball generate hoti hai, lekin usko ek lakh connections par bhejna padta hai. Agar sab ek saath reconnect karein toh database aur network dono pe load aayega.

Propose pre-serialized messages, bounded replay pages, shared recent history, heartbeat checks, reconnect jitter, backpressure, a reliable publication queue and monitoring of p95/p99 latency. Keep prediction decisions in the database. Compare these proposals with the measured two-process, 50-client local test. The latter does not establish 100,000-client capacity.

## 18–20 min · Rapid questions

| Interview prompt | Short answer |
| --- | --- |
| Can a fan register as admin? | Signup ignores client roles. Protected requests look up the current database role. |
| Why can a previous innings answer be correct? | It refers to the captured sequence. The innings may have changed while the model responded. |
| Is an HTTP 200 health response enough? | It proves the process answered. Check advancing sequence, replay, Redis fan-out and moderation separately. |
| What does an insight warning mean? | The background job failed. Check kind, stage and sequence. It does not roll back the stored delivery. |
| How do you prove a push was displayed? | Provider acceptance, worker receipt and visible OS banners are different observations. Test each independently. |
| What did AI help you build? | Describe Codex assistance honestly, show the tests you ran and explain one bug you independently verified. |

Finish by showing [the release evidence](../PROGRESS.md) and stating exactly which checks were local.

## A real example for the walkthrough

When I asked “how many sixes” by voice, Chrome transcribed it and let me check the text before sending. The answer showed four at delivery 2880. To check it, I filtered match 12, first innings, up to that sequence. Deliveries 2864, 2865, 2867 and 2876 were sixes. The sequence matters because a live answer can become outdated by the time a judge checks it.

Hinglish rehearsal — Voice se question text mein aata hai. Model question ka intent samajhta hai. Count hum stored balls se nikalte hain. Agar model available nahi hai, supported questions ke liye rules bhi hain. Answer ke saath delivery number dikhate hain taaki baad mein bhi verify kar sakein.

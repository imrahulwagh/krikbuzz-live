# Local architecture
```mermaid
flowchart TD
  Web[React] --> API[Express]
  API --> DB[(PostgreSQL)]
  Timer[Simulator] --> DB
  Timer --> Redis[(Redis)]
  Timer --> Hub
  Redis --> Hub[WebSocket hub]
  DB --> Hub
  Hub --> Web
```

A user has an Argon2id password hash and a server-assigned role. A JWT identifies the user. Protected handlers look up the current role in PostgreSQL. Redis counts authentication attempts. The role supplied by a signup client is ignored.

The simulator locks the demo match row and writes the updated snapshot and delivery together. Ball has a composite matchId and seq primary key. The score resets between innings, while the sequence survives match loops. The state JSON includes the current batting order. Prediction stores the unique choice and nullable points. ChatMessage stores accepted messages indexed by match and message ID.

A socket joins the live buffer before the replay query starts. PostgreSQL supplies rows above since in ascending order. The server drains the buffer and discards overlap using the last sent sequence. A gap triggers reconnection. Redis Pub/Sub is transient. A failed publish after commit can delay recovery until the next event. Add an outbox and heartbeat checks before scaling. At large fan counts, per-socket memory, repeated serialization, egress and reconnect bursts need measurement.

## Walkthrough in Hinglish
- apps/server/src/auth.ts — signup par password hash hota hai. Login ke baad token milta hai. Admin ka role database se verify hota hai.
- packages/cricket-engine/index.ts — wide aur no-ball par score badhta hai, legal ball count same rehta hai. 6 legal balls se over complete hota hai.
- apps/server/src/index.ts — pehle database commit hota hai, phir Redis event bhejta hai. Network gaya to client last seq bhejkar missed balls mangta hai.
- apps/web/src/main.tsx — React latest delivery se score dikhata hai. Browser mein network offline karke phir online karo aur sequence recovery dekho.

## Predictions and match rules
Overs are numbered 1–20. The simulator and POST /api/matches/demo/predictions both lock the same Match row with SELECT FOR UPDATE. The lock holder reads the latest snapshot. Only the next unstarted over is eligible. An opening wide or no-ball closes entries even with zero legal deliveries. The composite key includes the demo cycle, innings, over and fan. A request can include cycle to reject stale pages. A duplicate or closed window returns 409. A malformed bucket returns 400.

The final delivery and points update commit together. For the three ordered buckets the distance between predicted and actual index gives 10, 3 or 0 points. An innings ending partway through an over settles that over on its actual total. An over that never starts earns no points. GET /api/matches/demo/leaderboard shows the top 100 cumulative scores across demo cycles. The UI refreshes rankings on over and innings changes received over the socket. GET /api/matches/demo/predictions/me returns the fan's last 20 entries.

The simplified simulator rotates five bowlers, with up to four overs each. Wides and no-balls are one extra each with no bat runs. Simulated dismissals are bowler wickets. Free hits prevent those dismissals. Run-outs, byes, reviews and super overs are outside this simulation.

### Interview practice
Ek hi fan ke do tabs se same over ki prediction aayi toh kya hoga? Database ki unique key ek hi entry allow karti hai. Doosri request ko 409 milta hai. Agar ball aur prediction ek saath aaye toh dono same match row ka lock lete hain. Ball pehle commit hui toh server purane over ki prediction reject karta hai.

## Chat walkthrough
Chat aur ball messages same WebSocket se aate hain. Client type dekhkar unko alag handle karta hai. Chat ID ball ka sequence number change nahi karti. Redis sorted set mein server time ke hisaab se pichhle 10 seconds ki requests count hoti hain. Lua script atomic hai, isliye simultaneous requests limit cross nahi kar sakti. Approval ke baad PostgreSQL mein message save hota hai aur Redis Pub/Sub sabhi connected servers ko update deta hai.

The client merges history, socket messages and the POST response by database ID. On reconnect it fetches the latest 50 messages. Chat events are best effort. A Redis failure after a successful database write may delay visibility until refresh. Ball replay remains independent.

## Grounding and latency
The simulator saves a factual fallback with the ball, publishes the score, then schedules a separate asynchronous task. A model may choose one of four allowed commentary patterns. Only the server substitutes player names, events and numbers. The resulting update uses the original seq and a separate commentary message type. Model failure or invalid output keeps the rules version. This is constrained pattern selection. No arbitrary model text is rendered. A restart between commit and processing leaves the fallback in place. There is no durable retry queue yet.

Ask freezes the latest committed seq and scans backwards in batches up to the innings boundary. Supported questions map to fixed statistics in insights.ts. A configured model classifies the intent, checked against the local parser. The answer always comes from deterministic statistics. Unknown qualifiers, ambiguous intents and missing data trigger a refusal. The parser has a deliberately limited English vocabulary. At innings end the server stores a headline and three distinct highlights on the final ball. The model can select candidate indices only.

**Hinglish walkthrough**

- Score pehle database mein save hota hai aur WebSocket se fans ko milta hai. Commentary late aaye toh bhi next ball nahi rukti.
- Agar fan puche "Who is the top scorer?", server current innings ki last saved ball ka seq fix karta hai. Us snapshot ke batting records se maximum runs milte hain. Tie hua toh saare joint leaders dikhte hain.
- Model ke diye hue numbers use nahi hote. Model sirf approved format ya category choose kar sakta hai. Agar provider unavailable hai toh app rules mode use karti hai. Production chat ke liye moderation unavailable ho toh message publish nahi hota.

## Real matches and provider limits
A visible Real matches page checks our server every 30 seconds. Redis shares one snapshot across clients. In-play or near-start games use a three-minute refresh window, otherwise sixteen minutes. A 30-second lock prevents simultaneous fetches. A rolling Redis sorted set caps requests at 90 per 24 hours including errors, assuming Redis keeps its state. Other apps using the key and Redis resets are outside this budget. Failed refreshes expose only a generic state and the previous timestamped snapshot for up to a day. No provider payload is written to demo tables.

Walkthrough — Demo ka data simulator se aata hai. Real matches ka score API se aata hai. 50 fans ek saath page kholte hain toh Redis lock ki wajah se ek request provider ko jaati hai. Baaki fans cached score dekhte hain ya refresh ka wait karte hain. Agar key missing hai toh sirf official schedule aur links dikhte hain.

The score board uses cricScore instead of the first currentMatches page. It sorts in-play matches first, upcoming games by start time and recent results newest first. Match phase comes from provider flags, never the scheduled start. Compact team scores stay as text so missing data never becomes a fabricated zero. A new snapshot key prevents old completed-only pages from being reused while keeping the existing request budget.

The scorecard route reserves ten units in the same rolling 90-unit Redis budget as the fixture list. It never substitutes demo data for real player statistics. Only provider fields on the allowlist are returned. The selected innings defaults to the most recent.

The demo scheduler shares one pending tick per process across admin and timer requests. The database row lock still coordinates separate processes. Prisma waits up to five seconds for a transaction slot. A slow database can still delay a delivery beyond three seconds. Diagnose recurring P2028 errors with connection counts, PostgreSQL logs and Docker resource usage.

### Local inference
The optional ai Compose profile exposes Ollama only on the host loopback interface. The host Node process uses JSON mode and separate deadlines for insights (9 seconds) and moderation (10 seconds). The model selects a pattern by index, classifies questions against supported intents and ranks supplied highlights. The server owns the score arithmetic. Chat text is classified as untrusted input. A configured moderator must return a valid boolean decision. No browser receives model credentials. A hosted deployment would need its own reachable inference service.

### Wicket delivery

Only the simulator instance that committed a wicket starts the asynchronous Web Push job after score publication. WebSocket replay never calls this job. The server scans Redis in batches, deduplicates endpoints per delivery and removes expired subscriptions on 404/410. The push TTL is 30 seconds. This is best effort. A production audience would need a dedicated queue and bounded worker pool to prevent overlapping scans.

## Reconnect example

```mermaid
sequenceDiagram
    participant F as Fan
    participant H as WebSocket hub
    participant D as PostgreSQL
    participant R as Redis
    F->>H: Reconnect with since=104
    H->>H: Register socket and start buffering
    H->>D: Read ordered deliveries after 104
    R-->>H: Live 107 arrives during query
    D-->>H: Rows 105, 106, 107
    H-->>F: Deliver 105, 106, 107
    H->>H: Drop buffered duplicate 107
    R-->>H: Live 108
    H-->>F: Deliver 108
```

A fresh page requests a recent window of 36 deliveries. The full replay guarantee applies to a reconnect with a supplied sequence. Reloading offline restores the saved window. Chat uses its own recent history and has no delivery sequence guarantee.

## Stored relationships

```mermaid
erDiagram
    Match ||--o{ Ball : records
    Match ||--o{ Prediction : receives
    User ||--o{ Prediction : submits
    Match ||--o{ ChatMessage : contains
    User ||--o{ ChatMessage : writes
```

Match holds the latest state and sequence. Ball stores the complete state after a delivery plus its facts, commentary source, timestamp and optional summary. These snapshots simplify replay but consume storage. The prediction identity combines match, cycle, innings, over and user. A leaderboard is a grouped sum of settled points. No separate ranking row can drift from predictions.

### Delivery timing
After PostgreSQL commits, the writer broadcasts locally and then publishes through Redis. Each process encodes one live frame per broadcast. The cursor drops the writer’s Redis echo. WebSocket history uses 128-row pages, shares concurrent reads at the same cursor and clears pending read references on live broadcasts. HTTP history still returns all requested rows.

The contract test reports the original first-five window (initialMaxMs), which can include replay during TLS setup. It checks ordering throughout. Once every client has received a live delivery it measures the same next five sequences for all 50 connections. Every one must arrive in less than 1,000 ms. Replay runs before timing assertions so latency failures preserve reconnect diagnostics. Absolute latency compares database and client wall clocks. Synchronize both before testing.

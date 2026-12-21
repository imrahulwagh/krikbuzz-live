# Local architecture
```mermaid
flowchart TD
  Web[React] --> API[Express]
  API --> DB[(PostgreSQL)]
  Timer[Simulator] --> DB
  Timer --> Redis[(Redis)]
  Redis --> Hub[WebSocket hub]
  DB --> Hub
  Hub --> Web
```

A user has an Argon2id password hash and a server-assigned role. A JWT identifies the user. Protected handlers look up the current role in PostgreSQL. Redis counts authentication attempts. The role supplied by a signup client is ignored.

The simulator locks the demo match row and writes the updated snapshot and delivery together. Ball has a composite matchId and seq primary key. The score resets between innings, while the sequence survives match loops. The state JSON includes the current batting order. Prediction and ChatMessage tables are reserved for the upcoming features.

A socket joins the live buffer before the replay query starts. PostgreSQL supplies rows above since in ascending order. The server drains the buffer and discards overlap using the last sent sequence. A gap triggers reconnection. Redis Pub/Sub is transient. A failed publish after commit can delay recovery until the next event. Add an outbox, bounded replay pages and heartbeat checks before scaling. At large fan counts, per-socket memory, repeated serialization, egress and reconnect bursts need measurement.

## Walkthrough in Hinglish
- apps/server/src/auth.ts — signup par password hash hota hai. Login ke baad token milta hai. Admin ka role database se verify hota hai.
- packages/cricket-engine/index.ts — wide aur no-ball par score badhta hai, legal ball count same rehta hai. 6 legal balls se over complete hota hai.
- apps/server/src/index.ts — pehle database commit hota hai, phir Redis event bhejta hai. Network gaya to client last seq bhejkar missed balls mangta hai.
- apps/web/src/main.tsx — React latest delivery se score dikhata hai. Browser mein network offline karke phir online karo aur sequence recovery dekho.

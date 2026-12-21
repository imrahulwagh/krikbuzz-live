# 22 December 2026 • local checkpoint
- Local Node 24, Prisma 6, PostgreSQL 19 beta test binary and Redis 6.2. Compose targets PostgreSQL 16 and Redis 7. Docker and GitHub CI execution pending.
- Migration, health, fan signup and login, duplicate email, bad password, forbidden admin simulation, two engine tests, lint, TypeScript and build passed.
- Local test replayed three prior deliveries then observed 250 live messages across 50 sockets, maximum 73 ms from database timestamp. Simulated reconnect via since. Real network outage, restart, long replay and two-instance tests remain.
- Chromium tested live score, no horizontal page overflow and signup at 320, 390 and 1440 px.
- Next finish full scorecard, session restoration, admin provisioning, replay pagination and operational safeguards. Add predictions, leaderboard, moderated chat, AI commentary, grounded answers, summaries, bonuses and production verification. No hosted URL yet. See README for commands.

## 22 December • scorecard and prediction checkpoint
- Supersedes the prediction and scorecard tasks above. Implemented current batting and bowling, extras, partnership, required rate, free hits, prediction API, cumulative leaderboard and session restoration.
- Fresh local DB runs passed. Five engine tests, lint, TypeScript and production build passed. Chromium at 320, 390 and 1440 px submitted predictions and restored sessions. Eight concurrent requests yielded one accepted prediction and seven conflicts. The test independently checked a three-point result against the actual over and leaderboard.
- Two 50-client runs each received 250 live deliveries. Maximum delays were 43 ms and 25 ms. Second run verified ordered replay through the next live event.
- Remaining work includes moderated chat, runtime AI, full historical scorecards, heartbeat and long replay, multi-instance testing, bonuses and hosted verification. Deployment paused by request.

# Release review · 26 December 2026

**[Public demo](https://krikbuzz-live-3noj.onrender.com/#demo) deployed at 556e8b7. Windows Chrome received production wicket alerts with the demo tab closed.** The challenge deadline is 27 December at 11:59 PM IST. The submitted link must remain available through 31 January. Confirm both links before submission because the form locks them.

## Contract map

Use the origin serving the app. Replace M below with `/api/matches/demo`. Send JSON requests with Content-Type application/json. Protected routes require Authorization with a Bearer token.

| Method and path | Input and expected behaviour |
| --- | --- |
| GET /api/health | Exact response `{"status":"ok"}`. Process liveness only. |
| POST /api/auth/signup | email, password, name. Returns token and fan user. |
| POST /api/auth/login | email and password. Returns token and user. |
| GET /api/matches | Read the matches array and latest sequence. |
| GET M/balls?since=100 | Ascending balls with seq greater than 100. |
| WS /ws?matchId=demo&since=100 | Replay, then live JSON. Count only type ball for ordered delivery checks. |
| POST M/predictions | Fan. Send innings, over, bucket. Optional cycle rejects stale loops. A duplicate or closed window returns 409. |
| GET M/leaderboard | Top 100 by total settled points. |
| POST M/chat | Fan. Send text. Rejection 422, rate limit 429, unavailable moderation 503. |
| POST M/ask | Fan. Send question. Read answer, source and snapshot sequence. |
| POST M/simulate | Admin only. Missing token 401, fan 403. Shares the simulator timing guard. |

For test access use Create account with a new address and unique password. No shared admin password is committed. If the evaluator requires a precreated fan login, provision a disposable account on the final host and provide it through an approved channel. Local accounts do not automatically exist on a separate deployment.

## Before public hosting

1. Obtain approval for hosting. Verify free capacity, billing requirements and expiry through January. Do not enable paid services without explicit approval. No provider or free-tier uptime guarantee has been established.
2. Prefer an always-running container with HTTPS and WebSocket upgrades on the same origin. A sleeping HTTP process stops the simulator. Use the root Dockerfile with persistent PostgreSQL and shared Redis. Verify database storage growth at roughly 43,200 deliveries/day and measure actual row size. About 1.5 million deliveries accumulate over 35 days.
3. Use production-only DATABASE_URL, REDIS_URL and a strong shared JWT_SECRET. Set NODE_ENV=production. Keep private keys out of Git, browser bundles, request logs and screenshots. Leave optional CricketData disabled until the exposed key is replaced and publication rights are confirmed.
4. Configure a reachable inference service for both AI and moderation. A remote container cannot use the laptop's loopback server. Set the AI and MODERATION URL, model and key variables from .env.example. Check sustained latency and daily limits before release. Test that production chat works and fails closed during provider outages. Do not present rules fallback as successful model inference.
5. Optional Web Push requires stable VAPID keys shared by all instances and a browser subscription on the final origin. Never reuse a localhost subscription. Validate with the tab closed.
6. Run migrations, verify both schema revisions, and confirm the clock advances through innings transitions. Verify browser sign-in, score updates, predictions, chat and Ask in a fresh incognito session. Use a regular profile for permission-dependent bonuses.
7. Run authorized latency and reconnect checks from outside the host. Record region, client count, clock synchronization, maximum delay, loss and duplicates. Run the AI checks separately. Do not quote localhost measurements as public performance.

## Review risks

- A process can answer health while a dependency is down. Check the match sequence twice several seconds apart. Verify a live socket sees the same sequence.
- The current history path reads every row after the requested sequence in one query. A large since=0 request or a burst of reconnects can exhaust memory. Page internal reads and stream replay before large-scale use.
- Redis fan-out is transient. A database commit and a publish are separate operations. A reliable outbox and bounded retries are follow-up work.
- The AI task logs the affected delivery, kind and stage. A commentary failure leaves the original fallback available. An existing warning without those fields cannot identify its root cause.
- A model delay can leave rules commentary on some deliveries. Validate challenge coverage with the deployed model. A local sample is insufficient evidence of sustained LLM coverage.
- Repository history must reflect actual work across the required days. Check visible commits, public access, workflow results and secret history before submission. Never backdate commits.

## AI usage log

| Work | Assistance | Verification |
| --- | --- | --- |
| Planning and implementation | Codex generated and revised application code, scoring logic, API handlers and UI | Type checking, unit tests, browser and database integration checks |
| Debugging | Codex interpreted PowerShell logs and screenshots, changed startup, model diagnostics and alert recovery | Windows operator ran Docker and local AI commands and observed OS notifications |
| Runtime | Ollama Qwen2.5 1.5B selected commentary patterns and highlights, classified questions and moderated chat | Windows test recorded five functional passes and two correct classifications. Simulated-provider tests cover failure handling separately. |
| Documentation | Codex drafted diagrams, walkthrough and release notes | Review against source and rehearse in your own words before attesting understanding |

## Three-line submission draft

Krikbuzz Live lets fans follow a simulated T20, recover missed balls, predict overs, chat and ask about the current innings.
React and Node use PostgreSQL for ordered deliveries, Redis for fan-out and an LLM for constrained commentary, classification and moderation.
Next I would add durable publication retries, bounded replay and larger reconnect tests.

## Free staging deployment

[Open the Render Blueprint](https://dashboard.render.com/blueprint/new?repo=https://github.com/imrahulwagh/krikbuzz-live). Check both plans say Free and stop if billing is requested. The Docker image runs migrations at startup. Supply a dedicated empty PostgreSQL database via DATABASE_URL (direct TLS connection, e.g. Neon Singapore). Never reuse local credentials. The Blueprint generates JWT_SECRET and links internal Key Value. Deploy new versions manually.

Set AI_URL and MODERATION_URL to full OpenAI-compatible chat completions endpoints, AI_MODEL and MODERATION_MODEL to available model IDs and AI_KEY and MODERATION_KEY to provider secrets. Verify free quotas before use. A ball every three seconds alone can require 28,800 calls a day. Chat text and questions can reach these providers. Add a fresh VAPID key pair and subject in service settings for push. Keep CricketData disabled until the exposed credential is replaced.

Test cold startup, model classification, chat and replay on the public URL. Idle sleep pauses simulation. Free cache restarts can clear subscriptions and throttles. Monitor database size and compute usage. This staging configuration cannot guarantee continuous play through January 31.

### Neon migration lock timeout
If Prisma reports P1002 while acquiring pg_advisory_lock, check whether the endpoint is pooled. The Docker startup script uses the matching direct Neon hostname only for prisma migrate deploy. The app keeps DATABASE_URL unchanged. A failed migration prevents startup. If the direct connection also times out, check for a concurrent migration before retrying. Keep advisory locking enabled.

Before starting Prisma Migrate, the container reads the migration history on the direct connection. An exact match of names, SHA-256 checksums and successful completion states allows startup without requesting the migration lock. This verifies recorded history only. It cannot detect manual schema edits. Missing, uncertain or different history goes through normal Prisma deployment with locking enabled.

## Two-minute bonus walkthrough

1. Open the public demo in regular Chrome and sign in. Wait for the score to change. Under Ask the match, choose Voice question, allow microphone access, say “How many sixes?” and check the transcript. Press Ask and show the answer and delivery number.
2. Note the score, turn off Wi-Fi briefly and use a normal reload. Show the Saved demo score label, time and batting card. Reconnect and wait for Live and newer deliveries. A first visit requires connectivity.
3. With Wicket alerts On, close the demo tab while leaving Chrome open. Show a wicket notification from the public origin and select it to reopen the demo. Tab only requires the page to stay open. Test browser checks local display only.

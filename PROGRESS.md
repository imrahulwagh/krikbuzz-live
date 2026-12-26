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

## 22 December • fan chat checkpoint
- Added fan-only chat writes, public history, Redis fan-out, rolling 5/10s limit, client deduplication and local abuse rules. The optional model adapter passed mocked allow, deny and malformed-response tests. A live LLM is still unverified.
- Eight unit tests, lint, typecheck and build passed. Integration checks verified 401, 400, 422 and 429 responses, rate recovery, saved history and socket delivery. Chromium sent and reloaded chat at 320, 390 and 1440 px. All 250 live messages reached 50 sockets with a 93 ms local maximum. Replay passed.
- Next work includes live AI provider verification, grounded commentary and match questions. Hosting is still paused.

## 22 December • match insights checkpoint
- Added stored fallback commentary, constrained model patterns, authenticated current-innings Q&A, three-highlight reports and responsive UI.
- All 13 unit tests, build, lint and typecheck passed. Local HTTP tests checked snapshot accuracy and refusal. Chromium exercised questions at 320, 390 and 1440 px. Chat, prediction races, points and replay passed. 50 clients received 250 live events with a maximum observed delay of 395 ms.
- A delayed local HTTP mock proved the next innings could start before the final commentary returned and three highlights were stored. No live LLM credentials or hosted instance were used. Live provider verification, scaling tests, bonus features and production verification remain open.

## 22 December • clean installation repair
- Reproduced missing workspace entries with npm 11.6.2. Regenerated the lockfile without changing dependency versions. Clean Linux npm ci, Prisma generation, lint, typecheck, unit tests and build passed. Windows x64 dependency resolution passed a dry run. Native Windows installation awaits verification.

## 22 December • real match view
- Added separate real match schedule, BCCI links, provider score cards, filtering, caching and free-tier request limits. Demo API and scoring remain independent.
- 17 unit tests, lint, typecheck, production build, browser checks at 320/390/1440 and 50-client replay checks passed. Tested Redis quota and concurrency using a simulated upstream. Actual CricketData access and individual fixture coverage await the owner's free API key. No deployment or paid plan enabled.

## 22 December • live fixture discovery
- Replaced the offset-zero query with cricScore, preserved the Redis quota, added live-first ordering and team search. Tested a mocked live fixture following 25 results. All 18 unit tests, lint, types, build, three browser sizes, 50-client delivery and replay passed locally. Individual real-match coverage still needs verification with the local key.

## 22 December • detailed scorecards and simulator contention
- Added on-demand player tables, innings selection, free credit accounting and BCCI fallback. Prevented overlapping simulator tasks. The reported Windows transaction timeout was not reproduced locally.
- Passed 20 unit tests, typecheck, lint, build, 50-client replay, Redis weighted quota and three browser widths using simulated scorecard responses. Live scorecard entitlement is unverified.

### Scorecard recovery
Keep valid player rows when optional data is malformed. Show team scores during failures and classify provider errors without returning raw error bodies. Lint, typecheck, 25 tests, build, mocked fixtures and browser checks at 320/390/1440, local 50-client contract and replay passed. The live provider response on Windows remains unverified.

HTTP 200 with a missing scorecard now retains the reason even with malformed optional fields. Tested cached failure with a mock. Lint, typecheck, 26 tests and build passed. No player data returned in the user’s direct provider check.

### Offline demo and speech input
Lint, typecheck, 26 unit tests and build passed. Local Chromium at 320, 390 and 1440 px passed offline reload, return to live and simulated voice transcription. Physical microphone and device installation remain unverified. Local 50-client run received 250 events with 5 ms maximum, plus replay handoff.

### Responsive match dashboard
Added two themes, team shields, recent over chart, outcome animations and mobile section navigation. Passed lint, typecheck, 26 unit tests, build and Chromium 320/390/1440 including theme switching, mobile keyboard focus and offline reload. Local contract run received all 250 updates on 50 clients (9 ms maximum) and passed replay. These numbers exclude public network latency.

### Local AI profile
Added Docker Ollama setup, launch and five synthetic diagnostics. Lint, typecheck, 27 tests, build, 50 clients, replay, browser widths 320/390/1440, mocked diagnostics and delayed-provider innings test passed. Docker and real model performance on Windows still require verification.

### Provider request controls
Detailed third-party scorecards now require explicit opt-in. Confirmed missing cards cache for 24 hours. Lint, typecheck, 27 tests and build passed. Windows user reported all five local AI checks passing with a single commentary sample taking 2289 ms. Sustained throughput remains unverified.

### Live demo browser checks
Added npm run test:live-ai. Passed 5/5 in Chromium on an isolated server using real PostgreSQL and Redis with simulated model responses. Lint, typecheck, 27 unit tests and build passed. Windows Edge and live Ollama integration still need a run on the host.

### Ask under local inference load
Windows run passed all five functional checks but both statistical answers used rules. Original cause unknown. Added fallback diagnostics and separate classification requirement. Limited concurrent background commentary on local inference. Lint, typecheck, 29 tests, build and browser run with simulated provider passed (5/5 functional, 2/2 classifications). Real model retest pending.

### Wicket Web Push and Windows AI result
Windows live AI test passed 5/5 and both model classifications. Added authenticated demo alerts, signing key setup and service worker handling. Passed lint, typecheck, build, 30 tests and mock AI browser checks. Chromium opt-in and opt-out passed with simulated permission and push subscription on isolated Postgres and Redis. Actual OS notification delivery is unverified.

### Discoverable demo alerts
Moved the alerts control above the demo scoreboard, independent of delivery loading. Added guest sign-in, setup and browser guidance, and retry after a failed request. Passed lint, typecheck, 30 unit tests, build, simulated Chromium alert sign-in, 503 recovery, subscribe/unsubscribe and browser checks at 320/390/1440. Windows notification delivery remains unverified.

### Alert registration recovery
Added binary application server key handling and distinct browser, permission and HTTP errors. Added explicit tab-only notifications for new streamed wickets when registration fails. Passed lint, typecheck, build, 30 unit tests, mocked Chromium registration failure, tab fallback, 400 recovery and subscription removal, plus 50-client contract and replay. Original Windows failure stage and OS delivery remain unverified.

### Startup, dependency and alert checks
Added npm run local with Compose health checks and Test push with provider status and browser receipt. Updated Vitest and overrode two Prisma config dependencies. Clean install, Prisma generate and migrations, online npm audit (zero reported), lint, typecheck, 30 tests, build, simulated Chromium acknowledgement and 50-client replay contract passed. Docker Compose and real Windows banners remain unverified.

### Browser delivery and cross-instance replay
Windows user confirmed npm run local and zero npm audit findings. Provider accepted test push but Windows display remains unconfirmed. Added direct browser test, live-tab fallback and bounded acknowledgement wait. Passed lint, typecheck, build, 30 unit tests, simulated alerts and 320/390/1440 browser checks. Two local server processes shared PostgreSQL and Redis. 25 clients per instance received 250 expected live events with 7 ms maximum and replay passed.

### Alert setup timeout recovery
Decoupled Test browser and tab notifications from push subscription lookup. Added bounded worker and subscription checks. Lint, typecheck, 30 tests, build and browser checks at 320/390/1440 passed. Simulated an unresolved subscription lookup and verified direct notification calls and tab mode recovery. Windows display remains unverified.

### Insight recovery and walkthrough
- Windows screenshots show Chrome delivered demo wicket notifications. Subscription lookup also timed out. Closed-tab delivery remains unverified.
- Isolated commentary and summary errors and added stage logging without raw exception text. The old warning for sequence 5737 lacks enough detail to determine the cause.
- Local lint, typecheck, 31 tests, build, slow provider, Q&A, auth, replay, concurrent predictions and leaderboard passed. All 50 local clients received five live balls each (250 deliveries, maximum 8 ms). Public deployment and external latency checks remain pending.

### Free staging configuration
- Added Render Blueprint with free plans and external PostgreSQL and AI settings. Local lint, typecheck, 31 tests and build passed. Cloud provisioning and public tests pending.

### Render follow-up
- On 1c81b63 the public feed returned 25 rules deliveries, both stats queries reported invalid-json, unsupported questions were refused, abuse returned 422 and normal chat returned 503.
- Requested structured Cloudflare responses and handled single fenced JSON replies. Malformed moderation still fails closed. Replaced public configuration instructions with a demo link.
- Lint, typecheck, 32 tests including mocked Cloudflare replies, and build passed. Redeploy and live verification pending.

### Render migration startup
- Deploy 909a097 built successfully but hit P1002 on a PostgreSQL advisory lock via a pooled Neon endpoint. Docker now scopes a direct connection to the migration subprocess.
- Lint, typecheck, 34 tests and build passed. A stub verified migration arguments, direct hostname and propagation of exit codes 0 and 7. Render and Neon retest pending.

### Verified no-change startup
- Render 6ac1bd4 reached the direct endpoint but still timed out acquiring lock 72707369. The holder is unknown.
- Lint, typecheck, 35 tests and build passed. An isolated PostgreSQL test applied both migrations from empty, then verified startup history while a separate transaction held the same advisory lock. Render retest pending.

### Public latency investigation
- Windows against cb055e3 received 250/250 messages, maximum 1297 ms in the original window. This failed the threshold. A separate 502 was reported. Subsequent public HTTP checks returned 200 and demo sequence advanced from 1293 to 1387. Cause of the 502 is unknown.
- Broadcast locally after commit, share in-flight replay reads, and page WebSocket history. Report initial and connected windows separately with a strict sub-second check for all connected deliveries. See ARCHITECTURE.md for measurement details.
- Lint, typecheck, 35 unit tests and production build passed. Local PostgreSQL and Redis with two server processes passed auth, 50 clients, initial max 25 ms, 250 live deliveries (p95 25 ms, max 31 ms), and replay handoff. Public retest pending.

### Public verification · 26 December 2026 · 659585e
- Windows client against Render. First connected window measured 1168–1417 ms. After Windows reported a successful clock sync the same test passed with 50 clients and 250 ordered live deliveries. Minimum 114 ms, p95 and maximum 265 ms. Initial window maximum 1551 ms. All clients receiving by 1940 ms. Authentication, permissions and replay handoff passed. Wall-clock offsets can affect the measurements. A single pass does not guarantee future latency.
- Public prediction race accepted one of eight submissions, rejected seven with HTTP 409 and credited three points on the leaderboard. The authenticated alerts endpoint returned no public key. Closed-tab push remains unverified.

### Production bonus evidence · 26 December
- Windows screenshots show two Chrome wicket notifications from the Render origin with only New Tab visible, and a separate Brave local test in Tab only mode. Browser exit was not tested.
- Public JS contains saved-score and voice controls. Service worker and manifest returned HTTP 200. Live microphone and offline reload on the public origin still need device confirmation. Lint, types, 35 unit tests and build passed.

### Public offline and voice checks · 26 December
- Windows Chrome showed a saved match 11 score of 83/4 at 13.2 overs while reconnecting. Live mode resumed at 103/5 at 16.2 overs. A Chrome notification also showed the wicket at 101/5.
- Voice input transcribed “how many sixes” and the answer cited match 12, innings 1, delivery 2880. A separate read of the public balls API confirmed four sixes at sequences 2864, 2865, 2867 and 2876 in the 22 deliveries from 2859 through 2880. This verifies the answer. The screenshot alone cannot identify which intent classifier ran.

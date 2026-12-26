# Krikbuzz Live
Follow a looping T20 between Mumbai Waves and Pune Falcons. Watch each delivery, predict the next over, chat, and ask questions grounded in the current innings. The optional real-match feed has separate coverage.

[Watch the public demo](https://krikbuzz-live-3noj.onrender.com/#demo)

[Architecture](ARCHITECTURE.md) · [20-minute walkthrough](docs/WALKTHROUGH.md) · [Release checklist and API](docs/RELEASE.md) · [Test history](PROGRESS.md)

**Already set up on Windows?** Start Docker Desktop, wait for the engine, then run `npm run local` from the project root. Open [Live demo](http://localhost:3000/#demo). Leave the terminal open. First-time setup follows.

| Area | Evidence and limits |
| --- | --- |
| Auth, scoring, replay, predictions and chat | Tested locally. The demo emits approximately every two seconds. |
| AI | Local Ollama smoke tests passed. Overloaded or unavailable inference can produce rules commentary. |
| Redis fan-out | Two local processes, 50 clients, 250 live messages plus replay. Windows to Render after time sync: 250 live messages, maximum 265 ms. Initial window maximum 1551 ms. |
| Bonuses | Offline reload and Windows wicket notifications observed. Voice tested with simulated input. Production Chrome wicket banners observed with the demo tab closed. Brave showed the tab-only test. |
| Hosting | Render Free, Neon PostgreSQL and Render Key Value. Cold starts can delay first access. |

## Local setup on Windows
Use Node 24, npm and Docker Desktop with Linux containers. For a fresh clone with no .env, run these PowerShell commands from the project root. The following starts rules mode. For local AI, stop the server, run `npm run ai:setup` once, then `npm run local`.

```powershell
node -e "const fs=require('node:fs'),s=fs.readFileSync('.env.example','utf8');fs.writeFileSync('.env',s.replace('JWT_SECRET=', 'JWT_SECRET='+require('node:crypto').randomBytes(32).toString('hex')),{flag:'wx'})"
docker compose up -d --wait postgres redis
npm ci
npm run db
npm run build
npm start
```

Open http://localhost:3000 and choose Sign in then Create account. Use a fresh test email and a unique password of 8–128 characters. Never publish an admin login. Keep .env private. The compose credentials are exclusively for localhost. Use separate managed credentials in production. Rebuild after frontend edits.

## Check your changes
Run npm run lint, npm run typecheck and npm test. With a disposable running instance, wait eight seconds then run npm run test:contract. Run npx playwright install chromium and node tests/browser.mjs. These scripts create test users. BASE_URL selects the target. For remote latency measurements synchronize both clocks. Do not load test third-party systems without authorization.

## AI usage
Codex assisted with implementation, tests, debugging and documentation. See the [AI usage log](docs/RELEASE.md#ai-usage-log) for the division between development assistance and runtime inference.

## Play a prediction
Sign in, read the innings and over on the prediction card, then choose a bucket. Check your saved choice before the over starts. The leaderboard refreshes after scoring. Use GET /api/matches/demo/scorecard for the current state and nextOver. Submit that target with bucket via POST /api/matches/demo/predictions and a Bearer token. An example body is `{"innings":1,"over":3,"bucket":"6-10"}`.

On a fresh disposable instance run `node tests/predictions.mjs` to race eight submissions and check a settled result against stored deliveries. Allow two overs. Run near the start of the first innings so the match cannot finish before the test over starts.

## Fan chat
GET /api/matches/demo/chat returns the latest 50 messages oldest first. POST the JSON body `{"text":"Great over!"}` with a fan Bearer token. Messages are limited to 300 characters. Five valid submission attempts per rolling ten seconds are allowed per account, including rejected content. The sixth returns 429. A rejected message returns 422. Run `node tests/chat.mjs` against a local test instance.

Local development without MODERATION_URL uses a limited English and Hinglish rules filter. To enable model classification set MODERATION_URL to a trusted OpenAI-compatible chat completions endpoint, MODERATION_MODEL to its model ID and MODERATION_KEY to its server-only key when required. Only message text goes to the classifier. Use NODE_ENV=production for hosting. Production rejects messages with 503 if moderation is unavailable. Provider errors and malformed model output also prevent publication. Local Ollama has been tested. Hosted inference remains unverified.

## Ask the match and commentary
After pulling this update, apply both migrations with `npm run db`, rebuild with `npm run build` and restart with `npm start`. A local PostgreSQL database and Redis must be running. Existing .env files do not need AI credentials for local rules mode.

Sign in and type "Who is the top scorer?", "Who took the most wickets?", "How many sixes?" or "Last over runs?". The assistant answers supported English questions for the current innings only. POST /api/matches/demo/ask accepts a Bearer token and `{"question":"What is the current score?"}`. The reply includes answer, source and the snapshot sequence. A fan can ask 20 questions per minute. GET /api/matches/demo/summary returns the latest completed innings or null before the first finish.

Optional model mode uses AI_URL (full OpenAI-compatible chat completions URL), AI_MODEL and AI_KEY in the server environment. Configure moderation separately. With a provider, each ball is eligible for one compact facts request, each supported question sends its text for classification and each completed innings sends candidate highlights. At two-second intervals that is about 43,200 commentary requests daily. Check quotas and set a hard spending limit before enabling any metered endpoint. No service is enabled by default.

Run `node tests/ask.mjs` on a running disposable instance. For the delayed model test, use a separate EMPTY migrated database, running Redis and a stopped app. Run `node --env-file=.env --import tsx tests/slow-provider.mjs`. This seeds 119 deliveries and launches a temporary app with a loopback mock endpoint. The mock does not validate a real model.

## Real matches (optional, read-only)

Open http://localhost:3000/#matches to see the [BCCI schedule](https://www.bcci.tv/news/article/indias-squads-for-muthoot-fincorp-white-ball-series-against-sl-announced) and official links. The December 2026 series cards are a fixed schedule, independent of the score provider. A scheduled start never implies play has begun.

For in-app snapshots, use a [CricketData account](https://cricketdata.org/signup.aspx) and review its [pricing](https://cricketdata.org/pricing/) and [terms](https://cricketdata.org/terms-of-use/) before enabling. In the private root .env file add CRICKETDATA_KEY with your own key. Restart npm start. Never put a provider key in a VITE_ variable, screenshot, chat or commit. Leaving it blank disables all provider requests. Check provider permission before publishing scores publicly.

GET /api/fixtures returns normalized score snapshots from the [cricScore feed](https://cricketdata.org/cricket-score-cricscore-ecricscore-api/) covering live games and a seven-day window on either side. Search by team name or filter by match phase. The scoreText field preserves provider score strings. Coverage depends on the provider. These scores may be delayed or missing. The separate demo at /#demo retains its own WebSocket, commentary, predictions, chat and match questions. No real-world odds or simulated scores are attached to actual teams.

Run node tests/fixtures.mjs on a test instance with CRICKETDATA_KEY unset after installing Playwright Chromium. It exercises disabled mode and mocked snapshots.

### Detailed real scorecards
Real matches show team scores by default. Only enable CRICKETDATA_SCORECARDS=true in .env after confirming provider coverage. Restart the server to apply changes. Under Real matches, select **View scorecard** on a started game. Use the innings buttons to change innings. The server uses the existing CRICKETDATA_KEY and GET /api/fixtures/:id/scorecard for IDs in the cached list only. The [CricketData scorecard API](https://cricketdata.org/javascript-nodejs-code-samples-2/) has separate coverage and credit requirements. Budget ten free credits per uncached detail request. No automatic detail polling. Reopen after ten minutes for a new live snapshot. Finished cards and missing scorecards cache for a day. Other provider failures cache for five minutes. Missing fields appear as dashes. For the featured India vs Sri Lanka series the official BCCI link is also available.

### Offline scorecard and voice questions

Open the built app on localhost or HTTPS and let the live demo load once. Switch off the network and reload the demo. The service worker provides the public app shell. Local storage holds up to 36 public demo deliveries with a saved time. The first connection after a reload fetches the latest window. An open tab reconnects from its last sequence. Real fixtures, sign-in, chat, predictions and answers need connectivity. Clear site data to remove the offline snapshot.

Where the browser exposes speech recognition, tap **Voice question**, allow microphone access and speak in English. Review or edit the transcript before pressing **Ask**. Recognition may use the browser vendor's online service. Krikbuzz sends only the submitted text to its question endpoint. Typing remains available without microphone permission.

### Reading the dashboard

The shield beside each team identifies Mumbai Waves or Pune Falcons. The batting side appears first. The asterisk marks the striker during play. Partnership counts team runs since the last wicket, including extras. Each bar uses the latest cumulative over total from the recent delivery window, so the last bar can change during an over. Up to six overs appear. The chart never projects a final score.

Use the sun or moon to change themes. On smaller screens, the bottom controls move keyboard focus to the corresponding section. Reduced motion disables the celebration animation. Only the simulated match has predictions, Ask and fan chat.

### Local AI on Windows with Docker Desktop

Stop the existing Node server. From the repository root, with your existing .env and migrated database, run the following in PowerShell.

```powershell
npm run ai:setup
npm run build
npm run start:ai
```

Setup starts the database, Redis and an optional Ollama container on loopback port 11434. The first run downloads the Docker image and Qwen2.5 1.5B model (about 986 MB for the weights alone). Allow several GB of disk space. No API key or hosted AI account is required. The model remains in the models volume. If setup reports FAIL, run `npm run ai:check` again before starting. This checks five synthetic examples without writing to the match database. A pass is a smoke test, not a general accuracy guarantee.

On later starts use `docker compose up -d postgres redis ollama` then `npm run start:ai`. This process overrides both model destinations and removes inherited provider keys in memory. It leaves .env untouched. For a low-memory machine, stop Node, run `docker compose stop ollama` and use `npm start` to return to your original configuration.

Commentary latency consistently above 2 seconds means a single worker may fall behind. Live scores continue with factual fallback lines. Chat returns an error if configured moderation fails. The AI label is shown only on model-selected commentary. Check chat and Ask while the simulator runs to evaluate performance under contention.

### Five automatic checks on the running demo

With `npm run start:ai` running, open another terminal in the repository and run `npm run test:live-ai`. The test uses Windows Edge in headless mode on Windows or Playwright Chromium elsewhere. CHROME_PATH can override the executable. The test only targets 127.0.0.1:3000. Each run creates one QA Fan account with random credentials and posts one normal test message to the local database. It never needs the CricketData key.

The script looks for a new AI-labelled delivery and verifies its persisted source. It checks the top scorer and number of sixes against recorded balls up to each answer's sequence, tests refusal of a future prediction, then checks visible and stored chat. A correct answer marked rules means the fallback answered. The command returns a nonzero exit code on failure.

The live AI test separately requires 2/2 model classifications. Even with five functional passes it exits nonzero if either statistical question used rules. A timeout indicates the model deadline elapsed. An intent mismatch means the model disagreed with the validated question category. Neither changes the stored figures. Local commentary uses the factual fallback when an earlier insight request is still running so background work cannot queue indefinitely.

### Optional wicket alerts

After npm ci, run `npm run push:setup` once in the repository with an existing ignored .env. It generates a VAPID key pair locally. Keep the private key secret and use the same keys across instances. Rebuild and restart, sign in under Live demo, then press Wicket alerts and allow notifications. This requires a browser supporting Web Push on localhost or HTTPS. The browser push service receives an encrypted notification for new demo wickets. Test with the tab closed while the server and browser are running. Select the alert to reopen the demo.

Tap the same control to unsubscribe. Alerts can continue after sign-out. One subscription per account is stored in Redis for 30 days and can expire earlier if Redis loses its data. Confirm browser and OS notification settings if alerts are silent.

If browser push registration fails, the alert control shows the failing stage. After granting notification permission, select **Use tab alerts** if offered. A confirmation notification tests local delivery. Keep the Live demo open and connected. Reloading, switching to real matches or signing out ends this mode. Only newly streamed wickets trigger it. Tab alerts do not provide closed-tab Web Push.

### Daily startup and checking a missing banner

After installing dependencies and completing initial model setup, open Docker Desktop and run `npm run local`. Compose starts PostgreSQL, Redis and Ollama and waits for their health checks. Then the script generates Prisma Client, applies pending migrations, builds and starts AI mode. The first run after a Compose change may recreate containers. If a Redis subscription is lost, enable alerts again.

Close older Krikbuzz tabs before opening the updated demo. With Wicket alerts on, press **Test push**. A test is limited to once per 15 seconds per account and targets the current saved device. Provider acceptance only confirms handoff. The browser confirmation means the service worker finished its notification request. OS notification settings may still silence banners. During a live demo wicket the page also shows the score in the alert status.

**Test browser** asks the browser to display a local notification without contacting the push provider. **Test push** exercises the remote route. A missing acknowledgement after 30 seconds is inconclusive. With alerts enabled, live WebSocket wickets also request a local notification using the same tag as the remote push. This fallback requires an open, connected demo. It excludes replayed balls.

### Two-instance contract test

Start two servers on different ports sharing the same PostgreSQL database, Redis and JWT secret. Start the second after the first is ready. Set BASE_URL and SECOND_BASE_URL to their HTTP origins before running npm run test:contract. The test creates a fan account, distributes 50 clients evenly and reconnects through the second server. Use a disposable database. Local timing does not establish public internet latency.

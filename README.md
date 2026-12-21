# Krikbuzz Live
A mobile-first T20 simulator and match centre. This is a development checkpoint. See PROGRESS.md for coverage.

## Local setup on Windows
Use Node 24, npm and Docker Desktop with Linux containers. Run these PowerShell commands from the project root.

```powershell
Copy-Item .env.example .env
node -e "const fs=require('node:fs'),s=fs.readFileSync('.env','utf8');fs.writeFileSync('.env',s.replace('JWT_SECRET=', 'JWT_SECRET='+require('node:crypto').randomBytes(32).toString('hex')))"
docker compose up -d
npm ci
npm run db
npm run build
npm start
```

Open http://localhost:3000 and choose Sign in then Create account. Use a fresh test email and a unique password of 8–128 characters. Never publish an admin login. Keep .env private. The compose credentials are exclusively for localhost. Use separate managed credentials in production. Rebuild after frontend edits.

## Check your changes
Run npm run lint, npm run typecheck and npm test. With a disposable running instance, wait eight seconds then run npm run test:contract. Run npx playwright install chromium and node tests/browser.mjs. These scripts create test users. BASE_URL selects the target. For remote latency measurements synchronize both clocks. Do not load test third-party systems without authorization.

## AI usage
Codex generated this development checkpoint including source, tests and documentation. Runtime LLM integration remains pending. Review each module before submission.

## Play a prediction
Sign in, read the innings and over on the prediction card, then choose a bucket. Check your saved choice before the over starts. The leaderboard refreshes after scoring. Use GET /api/matches/demo/scorecard for the current state and nextOver. Submit that target with bucket via POST /api/matches/demo/predictions and a Bearer token. An example body is `{"innings":1,"over":3,"bucket":"6-10"}`.

On a fresh disposable instance run `node tests/predictions.mjs` to race eight submissions and check a settled result against stored deliveries. Allow two overs. Run near the start of the first innings so the match cannot finish before the test over starts.

## Fan chat
GET /api/matches/demo/chat returns the latest 50 messages oldest first. POST the JSON body `{"text":"Great over!"}` with a fan Bearer token. Messages are limited to 300 characters. Five valid submission attempts per rolling ten seconds are allowed per account, including rejected content. The sixth returns 429. A rejected message returns 422. Run `node tests/chat.mjs` against a local test instance.

Local development without MODERATION_URL uses a limited English and Hinglish rules filter. To enable model classification set MODERATION_URL to a trusted OpenAI-compatible chat completions endpoint, MODERATION_MODEL to its model ID and MODERATION_KEY to its server-only key when required. Only message text goes to the classifier. Use NODE_ENV=production for hosting. Production rejects messages with 503 if moderation is unavailable. Provider errors and malformed model output also prevent publication. No live provider has been validated.

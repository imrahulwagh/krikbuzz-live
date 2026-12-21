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

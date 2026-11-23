# Release runbook

This candidate is not production-ready. Staging is unavailable; local synthetic
browser suites and local GET-only checks cannot prove provider, email, deployment,
capacity or real-role authorization in the target environment. See blockers.md.
No deployment, seed, worker, campaign, payment or financial mutation is authorized
by the frontend milestone.

## Reproduce the frontend evidence

1. Use Node 24 and `npm ci` in an isolated checkout. Review public `.env.example`;
   never use production credentials. Install `npx playwright install chromium firefox webkit`
   (CI uses `--with-deps` on Linux).
2. Run `npm run check`: formatting, lint, strict types, unit/integration coverage,
   production build, initial JS budget and supplied-reference mapping validation.
   The bundle budget counts the static entry graph with per-file gzip, not just
   the entry file; lazy staff code stays deferred. It excludes media/provider time.
3. Run `npm run test:e2e` sequentially after quality checks. Projects are Chromium,
   mobile Chromium, Firefox and WebKit. API traffic is synthetic/intercepted;
   never point this suite at a real production environment. Review retries and
   attachments, not just a green aggregate. Accessibility scans cover WCAG 2 A/AA
   and 2.1 A/AA rules with no rule exclusions. Incomplete/manual checks and screen
   reader/device acceptance remain separate; no automated scan proves full access.
4. `npm run check:backend:local -- http://127.0.0.1:4000` runs only fixed unauthenticated
   GET probes on loopback. It refuses non-loopback origins, credentials, redirects
   and arbitrary paths. Evidence contains statuses/booleans only, not response
   bodies, account IDs or tokens. It does not start a backend or run its workers.
   This is local evidence, not authenticated staging/payment acceptance.
5. Keep the exact commit, lockfile, immutable dist artifact, checksums and approved
   public build configuration. Read bundle-metrics.json, local-backend.json and
   screenshot-matrix.json with their stated limitations. The prompt asks for 90
   screenshots; only 89 references are supplied/inventoried. Do not claim 90/90.

## Staging and release gates

Appoint infrastructure, finance, support and acceptance owners. Obtain staging
host/region/domain/budget approval, separate private test data and provider test
accounts. Apply the backend's approved deployment/migration/restore runbook; this
frontend changes no backend schema. Do not run disposable backend seeds against
retained development/production data. Preserve seven-day holds, server totals,
maker/checker permissions and deferred identity collection.

Validate TLS/DNS, same-origin API proxy, SPA deep links, no-store private responses,
immutable assets, missing asset/API status, CSP, security headers and log redaction
on staging. Verify auth expiry/revocation/concurrent refresh, guest ownership,
role changes and denied APIs with real designated test accounts. Test real backend
uploads, oversell/version races, payment initialization/replay, signed webhook and
receipt verification, returns/refunds, separate finance approval and original
reference reconciliation under approved sandbox procedures. Never infer a payment
from a browser redirect or approval from a hidden control.

Paystack sandbox collection/refund/transfer, public webhook acceptance, transactional
Gmail receipt and marketing sender/consent/unsubscribe acceptance need independent
evidence and authority. Marketing workers stay disabled until approved. A queued
campaign or transport acceptance is not recipient delivery/read. Run sustained
capacity, backups/restore and monitoring exercises on the selected host; local
bundle timing and backend readiness do not substitute for them.

Only after blocked gates are resolved or explicitly accepted at their real scope:
review the final artifact/PR and obtain explicit deployment approval. The coding
agent must not merge or deploy this candidate automatically.

## Rollback and uncertain effects

Keep the prior immutable frontend release and its hashed assets. If static
navigation/rendering regresses, switch the static release pointer back, preserving
API routing and backend records; validate direct deep links and cache headers.
Do not roll back backend schemas/financial ledgers to undo a frontend deployment.
Do not replay unknown payment/refund/payout, banner, support, suppression or campaign
actions with a new key. Keep the original browser tab/key where available, inspect
fresh authoritative records and involve the designated operator. Auth refresh
rotation is consumed once and must fail closed after uncertainty.

For a missing JS chunk, preserve older assets first, then use the visible recovery
link or a controlled reload after reviewing unresolved operations. Reload loses
memory-only sessions/guest credentials/keys. If no safe readback contract exists
(e.g. unknown suppression), stop that operation and investigate backend records;
never fabricate a successful outcome or delete history.

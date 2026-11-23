# M15 release candidate notes

This is a release-preparation candidate, not deployment or production acceptance.
Approved M00-M14 behavior is retained: storefront/auth/catalogue/basket/checkout,
known-order tracking, seller catalogue/orders/earnings, administrator operations,
separate finance maker/checker workflows, company support and marketing content.
Identity collection and missing backend capabilities remain explicitly unavailable.

M15 defers business pages behind lazy route boundaries with recoverable loading/
error behavior, preserving per-store credentials, one RTK API and current guards.
Public storefront entry points avoid pulling in private page barrels. Production
JS budgets cover the full static dependency graph, with a 200 KiB gzip initial
budget and 400 KiB largest raw chunk budget. Raw timing is local evidence only.

Release verification adds Firefox/WebKit alongside desktop/mobile Chromium,
automated accessibility scans, token-expiry/uncertain-refresh and role isolation
checks, lazy-chunk failure recovery, no-secret storage assertions and deferred
staff-code checks. The decorative brand mark is an aria-hidden SVG so its text
does not contradict the link's accessible label. No accessibility rule is disabled.
Contrast is corrected for the seller callout and mobile workspace wordmark;
explicit skip-link tab stops preserve keyboard access in Windows WebKit.

All 89 supplied screenshot files have route/API/test/limitation mappings; the
requested 90th reference is absent. This is a functional coverage audit, not a
claim of pixel-perfect screenshot equivalence. Twelve real local GET-only probes
passed; no authenticated or staging mutation/provider test was authorized or run.
The environment guide, same-origin Nginx templates, runbook and blocker ledger
explain the remaining deployment/provider/operational acceptance gates.

See [M15](../milestones/M15.md) for actual final suite counts and PR/CI status. No PR merge, live worker,
real email, marketing, payment, refund, payout or deployment was executed.

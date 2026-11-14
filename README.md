# TestStore frontend

React + TypeScript + Vite foundation for customer storefront, seller dashboard,
and admin dashboard. M00 established the infrastructure, M01 the shared layouts,
and M02 authentication/access. M03 adds the live storefront catalogue. Other
business sections retain coming-soon states; product details/cart belong to M04.

Use Node 24 and npm. Run `npm ci`, copy `.env.example` to `.env.local`, then
`npm run dev`. The public API base defaults to `/`; Vite development proxies
`/api/v1` to the local backend at `http://localhost:4000`. Start that backend
separately. Endpoint paths retain `/api/v1`, so do not duplicate that prefix in
`VITE_API_BASE_URL`. All Vite variables are public; no secrets.

Routes include `/`, `/shop`, `/categories`, `/categories/:slug`, account forms,
`/seller` and `/admin`. Search, filters, sort and pagination are shareable URL
state. Seller entry requires an approved seller record; admin requires the
administrator role. Sessions stay in memory, so reload requires sign-in. Backend
email delivery requires its separately configured email worker.

```sh
npm run check
npx playwright install chromium
npm run test:e2e
```

`check` runs format, lint, types, unit tests/coverage, and production build.
`test:watch` runs unit tests interactively; `format` formats maintained files.
CI installs Chromium with system dependencies and tests desktop/mobile layouts.

| Directory        | Responsibility                                        |
| ---------------- | ----------------------------------------------------- |
| src/app          | Providers, store, typed hooks, route composition      |
| src/areas        | Customer, seller, admin shells                        |
| src/features     | Auth, seller access and storefront catalogue modules  |
| src/shared       | API infrastructure, config, CSS tokens, UI primitives |
| src/test and e2e | Unit setup and browser smoke tests                    |
| docs             | Architecture, audits, milestone records               |
| .github          | CI, draft PR automation, PR template                  |

Read [architecture](docs/architecture.md), [design audit](docs/design-audit.md),
[API audit](docs/api-audit.md), [Git workflow](docs/git-workflow.md),
[M00 summary](docs/milestones/M00.md), [M01 summary](docs/milestones/M01.md),
[M02 summary](docs/milestones/M02.md), [M03 summary](docs/milestones/M03.md), and
[AGENTS.md](AGENTS.md).
Local references are in `teststore/` and `api/`. Production hosting must rewrite
SPA deep links to `index.html` and proxy API routes separately. Vite preview does
not proxy the real backend. M03 requires human review before M04; never auto-merge.

`/support` and the unimplemented dashboard business sections remain placeholders.
Workspace sidebars become accessible modal navigation
below 901px. Browser tests save layout screenshots under ignored `test-results/`.
CI retains them in the `playwright-results` artifact for seven days.

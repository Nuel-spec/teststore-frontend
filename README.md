# TestStore frontend

React + TypeScript + Vite foundation for customer storefront, seller dashboard,
and admin dashboard. M00 contains application shells only.

Use Node 24 and npm. Run `npm ci`, copy `.env.example` to `.env.local`, then
`npm run dev`. Routes: `/`, `/seller`, `/admin`. The default API URL `/api` is a
placeholder; M00 makes no backend calls. Configure the verified backend origin
with `VITE_API_BASE_URL` before integration. All Vite variables are public; no secrets.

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
| src/features     | Future approved business modules                      |
| src/shared       | API infrastructure, config, CSS tokens, UI primitives |
| src/test and e2e | Unit setup and browser smoke tests                    |
| docs             | Architecture, audits, milestone records               |
| .github          | CI, draft PR automation, PR template                  |

Read [architecture](docs/architecture.md), [design audit](docs/design-audit.md),
[API audit](docs/api-audit.md), [Git workflow](docs/git-workflow.md),
[M00 summary](docs/milestones/M00.md), and [AGENTS.md](AGENTS.md).
Local references are in `teststore/` and `api/`. Production hosting must rewrite
SPA deep links to `index.html`. Human approval is required before M01; never auto-merge.

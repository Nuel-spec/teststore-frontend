# TestStore frontend

React + TypeScript + Vite foundation for customer storefront, seller dashboard,
and admin dashboard. M00 established the infrastructure, M01 the shared layouts,
and M02 authentication/access. M03 adds the live storefront catalogue; M04 adds
product details and baskets. M05 adds checkout, address selection/entry, delivery
quotes, order reservations and server-verified online payment/receipts. M06 adds known-order tracking and
private company support messaging. Full customer order history remains blocked
until the backend provides an owned order-list endpoint.
M07 adds seller applications, approval status and read-only profile/verification/
security settings. Identity collection and seller-profile editing are blocked by
the current backend contracts.
M08 adds owned seller product lists, draft creation/editing, protected product
images and confirmed stock adjustments. Only administrators can publish products;
product deletion, stock history and reserved totals are unavailable.

M09-M14 add seller preparation, exact earnings and masked bank setup; administrator
seller/order/returns/catalogue/content workflows; separate finance approvals;
reports/CSV and staff support. Missing backend contracts stay visible rather than
simulated. M15 prepares release hardening with lazy business routes, bundle
budgets, accessibility and Chromium/mobile Chromium/Firefox/WebKit checks.
**This candidate is not production-ready:** staging/provider/hosting acceptance
is outstanding. Read the [release notes](docs/release/release-notes.md),
[blockers](docs/release/blockers.md), [environment guide](docs/release/environment.md)
and [runbook](docs/release/runbook.md) before any deployment decision.
Use Node 24 and npm. Run `npm ci`, copy `.env.example` to `.env.local`, then
`npm run dev`. The public API base defaults to `/`; Vite development proxies
`/api/v1` to the local backend at `http://localhost:4000`. Start that backend
separately. Endpoint paths retain `/api/v1`, so do not duplicate that prefix in
`VITE_API_BASE_URL`. All Vite variables are public; no secrets.

Routes include `/`, `/shop`, `/categories`, `/categories/:slug`, `/products/:id`,
`/basket`, `/checkout`, `/checkout/orders/:id`, `/orders`, `/orders/:id`,
`/support`, `/support/:id`, account forms,
`/seller`, `/seller/apply`, `/seller/products`, `/seller/products/new`,
`/seller/products/:productId/edit`, `/seller/inventory`, `/seller/settings/profile`,
`/seller/settings/verification`, `/seller/settings/security` and `/admin`.
Search, filters, sort and pagination are shareable URL state. Seller operations
require an approved seller record; authenticated applicants can open application
and settings pages before approval. Admin requires the
administrator role. Sessions stay in memory, so reload requires sign-in. Backend
email delivery requires its separately configured email worker.

Customer baskets persist on the backend and return after signing in again.
Guest credentials stay in memory: refreshing ends access to that guest basket.
Sign in and explicitly transfer guest items before leaving to retain them in an
account basket. Writes use server prices/versions and idempotency keys; uncertain
changes offer an explicit same-operation retry. Adding does not reserve stock.

Checkout quotes use backend NGN totals and expire after 15 minutes. Placing an
order reserves stock for 15 minutes; online payment is the only supported method.
Open the hosted payment link in its separate tab, then check status on the order
page. Redirect status is never proof of payment. Fake/test payments and receipts
are labeled. The backend's default fake provider transfers no money and its hosted
URL is intentionally unusable. Paystack sandbox acceptance remains separate.
Guests use distinct memory-only basket/order credentials and lose access on reload;
sign in and transfer the basket before placing an order for account recovery.
Customer orders can be recovered by signing in with their bookmarked order URL.
Keep the payment reference for verification after reload; initialization keys are
memory-only and a new key cannot replace an existing payment intent. No card data
or payment secret belongs in frontend configuration.

Use the checkout confirmation's tracking link or enter a known order ID at
`/orders`. Tracking shows server-reported fulfilment independently of payment;
no courier dates are invented. Paid orders retain protected receipt access.
Support requires a customer sign-in and uses documented HTTP threads/messages.
Refresh explicitly for replies and load additional history as needed. Message
acceptance does not prove delivery/read status. After a lost create/send response,
keep that conversation open and retry the same prepared request. Message IDs stay
exact decimal strings, including values above JavaScript's safe integer range.

Use **Sell on TestStore** to submit an individual or business application. Creation
is not automatically retried; recover uncertain outcomes by refreshing the owned
application. Manual approval is separate from identity verification. The current
backend does not collect identity documents/numbers/biometrics, edit seller
profiles or reopen rejected applications. Settings therefore show actual profile
values and availability explanations. Security links to the existing email-token
password-reset flow; there is no invented dedicated password-change API.

Approved sellers can add a draft product, then upload images and adjust stock
separately. Prices are entered in NGN and sent as exact integer minor units.
Content/image changes return products to draft; stock-only changes preserve
publication. Review and confirm signed stock adjustments before submitting.
After uncertain creation or stock responses, keep the page open and retry the
same prepared request. Content/image changes require fresh reads and review,
never blind retries. Prepared requests are memory-only and are lost when leaving
the page. Inventory summaries describe the current page, not catalogue-wide totals.

```sh
npm run check
npx playwright install chromium firefox webkit
npm run test:e2e
```

`check` runs format, lint, types, unit tests/coverage, and production build.
`test:watch` runs unit tests interactively; `format` formats maintained files.
CI installs Chromium, Firefox and WebKit with system dependencies and runs all four browser projects.

| Directory        | Responsibility                                                 |
| ---------------- | -------------------------------------------------------------- |
| src/app          | Providers, store, typed hooks, route composition               |
| src/areas        | Customer, seller, admin shells                                 |
| src/features     | Auth, catalogue, checkout, orders, seller profiles and support |
| src/shared       | API infrastructure, config, CSS tokens, UI primitives          |
| src/test and e2e | Unit setup and browser smoke tests                             |
| docs             | Architecture, audits, milestone records                        |
| .github          | CI, draft PR automation, PR template                           |

Read [architecture](docs/architecture.md), [design audit](docs/design-audit.md),
[API audit](docs/api-audit.md), [Git workflow](docs/git-workflow.md),
[M00 summary](docs/milestones/M00.md), [M01 summary](docs/milestones/M01.md),
[M02 summary](docs/milestones/M02.md), [M03 summary](docs/milestones/M03.md),
[M04 summary](docs/milestones/M04.md), [M05 summary](docs/milestones/M05.md),
[M06 summary](docs/milestones/M06.md), [M07 summary](docs/milestones/M07.md),
[M08 summary](docs/milestones/M08.md), and
[AGENTS.md](AGENTS.md).
Local references are in `teststore/` and `api/`. Production hosting must rewrite
SPA deep links to `index.html` and proxy API routes separately. Vite preview does
not proxy the real backend. M08 requires human review before M09; never auto-merge.

The unimplemented dashboard business sections remain placeholders.
Workspace sidebars become accessible modal navigation
below 901px. Browser tests save layout screenshots under ignored `test-results/`.
CI retains them in the `playwright-results` artifact for seven days.

Release commands: `npm run check:bundle` measures the built initial static JS graph;
`npm run audit:release` checks all 89 supplied reference mappings (90 requested,
one absent); `npm run check:backend:local -- http://127.0.0.1:4000` is an explicitly
local, fixed GET-only smoke with sanitized evidence. Browser/API mocks are never
proof of staging or live provider acceptance. All commands and rollback/uncertain
operation procedures are detailed in the release runbook.

Additional routes include `/seller/earnings`, `/seller/payouts`, `/seller/orders`,
`/admin/catalogue`, `/admin/orders`, `/admin/returns`, `/admin/sellers`,
`/admin/finance`, `/admin/reports`, `/admin/content`, `/admin/support`,
`/admin/audit-log`, `/admin/staff`, the finance-role `/finance` workspace and the
support-role `/staff/support` workspace. General audit/staff-management APIs,
identity collection and other known backend gaps remain unsupported.

Local Redux debugging: run `npm run dev`, reload `http://localhost:5173`, then
open Chrome DevTools → Redux. Choose **TestStore (local debug)** if more than one
store is listed. The monitor shows action/endpoint names and query/mutation
statuses only; inputs, payloads, errors, private cache keys and account data are
omitted. Time travel, dispatch, import/export and persistence are disabled.
Production builds and `npm run preview` do not connect to the extension.

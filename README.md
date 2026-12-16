# TestStore Frontend

A React and TypeScript e-commerce application with dedicated customer, seller, administrator, finance and support experiences. Built with Vite, it connects to a REST API to support product discovery, baskets, checkout, order tracking, seller operations and administration.

The project demonstrates frontend architecture, role-based interfaces, API integration, state management, responsive layouts and browser testing.

## Features

### Customer storefront
- Browse and search products, categories and product details.
- Manage baskets and proceed through checkout.
- Select delivery addresses and request delivery quotations.
- Place orders and track known orders.
- Access protected receipts and customer support conversations.

### Seller workspace
- Submit seller applications and view approval status.
- Create and manage draft products.
- Upload product images and adjust stock.
- Access earnings, payout and order workflows where supported by the backend.

### Administration and operations
- Manage seller, order, returns and catalogue workflows.
- Access content management and reporting features.
- Separate finance approval and support workspaces.
- Export supported reports and CSV data.

### Engineering and reliability
- Role-based route access and protected workflows.
- Shareable URL state for search, filters, sorting and pagination.
- Server-authoritative prices and order/payment status.
- Idempotency-aware handling of important operations.
- Responsive navigation and lazy-loaded business routes.
- Unit tests, end-to-end browser tests and CI checks.

## Technology Stack

- **Frontend:** React, TypeScript
- **Build tool:** Vite
- **Styling:** CSS
- **Testing:** Unit tests and Playwright
- **Quality checks:** Formatting, ESLint, TypeScript checks and production builds
- **Automation:** GitHub Actions
- **Backend integration:** REST API

## Getting Started

### Requirements

- Node.js 24
- npm
- A running local instance of the TestStore backend

### Installation

```bash
git clone https://github.com/Nuel-spec/teststore-frontend.git
cd teststore-frontend
npm ci
```

### Environment configuration

Copy `.env.example` to `.env.local` and configure the public frontend environment variables.

The Vite development server proxies `/api/v1` to the local backend at `http://localhost:4000` by default. Start the backend separately.

Vite environment variables are exposed to the browser. Do not put passwords, API secrets or private credentials in frontend environment files.

### Run locally

```bash
npm run dev
```

### Run quality checks

```bash
npm run check
```

This runs the project's formatting, linting, type checks, unit tests and production build checks.

### Run end-to-end tests

```bash
npx playwright install chromium firefox webkit
npm run test:e2e
```

See the project documentation for additional testing and release commands.

## Project Structure

| Directory | Responsibility |
|---|---|
| `src/app` | Providers, store, hooks and route composition |
| `src/areas` | Customer, seller and admin application shells |
| `src/features` | Authentication, catalogue, checkout, orders and support |
| `src/shared` | API infrastructure, configuration and reusable UI |
| `src/test` | Unit test setup |
| `e2e` | Browser end-to-end tests |
| `docs` | Architecture, audits, milestones and release documentation |
| `.github` | CI workflows and pull request templates |

## Important Project Limitations

This is an actively developed release candidate, not a production-ready deployment.

Some workflows depend on backend capabilities that are not yet available. These include full customer order history, certain seller profile and identity operations, and some administrative capabilities.

The default backend payment provider is a fake/test provider and does not transfer money. Paystack sandbox acceptance and real provider verification remain separate requirements.

Staging validation, provider acceptance, hosting configuration and deployment approval are still outstanding. Automated tests and local checks do not establish live production readiness.

## Further Documentation

For detailed implementation and operational information:

- [Architecture](docs/architecture.md)
- [Design audit](docs/design-audit.md)
- [API audit](docs/api-audit.md)
- [Git workflow](docs/git-workflow.md)
- [Release notes](docs/release/release-notes.md)
- [Release blockers](docs/release/blockers.md)
- [Environment guide](docs/release/environment.md)
- [Release runbook](docs/release/runbook.md)

Detailed milestone records are available in the `docs/milestones/` directory.

## Deployment Notes

Production hosting must support SPA deep-link fallback to `index.html` and separately configure API routing. Vite preview does not proxy the real backend.

Consult the release blockers, environment guide and runbook before making deployment decisions.

---

**Author:** [Nuel-spec](https://github.com/Nuel-spec)

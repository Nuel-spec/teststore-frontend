# M00 architecture decisions

Status: implemented for review, 2026-11-08.

## ADR 001: One SPA, three areas

One React/TypeScript/Vite build provides `/`, `/seller`, and `/admin`. Storefront
owns a header/footer shell; seller and admin compose a shared workspace shell.
This minimizes duplicated infrastructure. Separate deployments can follow when
ownership or performance requires them. Production hosting must rewrite SPA deep
links to `index.html`, with API requests routed separately.

These are publicly accessible foundation placeholders. Route separation is not
authorization; future security requires backend enforcement and an approved milestone.

## ADR 002: Feature modules and state

Dependencies flow `app → areas → features → shared`. App composes infrastructure;
areas compose routes/layouts; future features group business capabilities with
public exports; shared holds primitives and infrastructure. ESLint guards shared
imports. No speculative domain slices or response models.

One RTK Query service supports feature endpoint injection, following
[official guidance](https://redux-toolkit.js.org/rtk-query/usage/code-splitting).
Use React for local state, URLs for navigable state, React Hook Form/Zod for forms,
and Redux slices for shared client state only. Store factories isolate tests.

## ADR 003: Configured backend origin

Zod validates `VITE_API_BASE_URL` centrally. `/api` is a local placeholder, not a
confirmed service. Configure the backend origin before integration. Endpoint paths
will retain documented prefixes, including `/api/v1` or `/health`. No credentials
policy, token storage, refresh flow, or business endpoints are implemented in M00.

## ADR 004: Small design foundation

Use semantic CSS tokens, buttons, fields, cards, badges, and shell composition.
Colors and spacing approximate screenshots; exact fonts/assets require source
designs. Tables, dialogs, charts, and checkout steppers wait for real requirements.
M00 shells show no fabricated metrics or product content.

## ADR 005: Delivery

Node 24, npm lockfile, strict TypeScript, ESLint, Prettier, Vitest/Testing Library,
and production-build desktop/mobile Chromium tests. Coverage is reported without
an arbitrary M00 percentage gate. Milestone PRs require human review and approval.

The dependency tree overrides transitive `minimatch` to `^11.0.1` to resolve
GHSA-g3hv-75wg-m249 in development lint tooling. Reassess this override when the
upstream dependencies adopt the patched major; lint checks verify compatibility.

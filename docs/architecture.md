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

## ADR 006: Area-owned navigation drives layout routes

M01 defines seller/admin menus in each area's `navigation.ts`. App composition
uses the same definitions to create section routes. Shared workspace components
receive typed metadata through props, preserving downward dependencies. Storefront
category routes similarly use area-owned UI metadata; these are not backend IDs.
Unimplemented sections show explicit coming-soon states without simulated data or
dead controls. Shared headings own breadcrumbs and document titles.

## ADR 007: Native dialog for narrow-screen navigation

Below 901px, desktop sidebars are replaced by a shared modal drawer built on the
native dialog element. The browser provides modal semantics and background inertness;
explicit first/last Tab wrapping keeps keyboard focus in navigation. The drawer
locks body scroll and restores the previous style during cleanup, including
unmounts and desktop resizing. Closing restores the trigger; changing sections
focuses the new main landmark after router navigation. Browser tests exercise
these interactions in real Chromium rather than mocking native modal behavior.
Chromium desktop/mobile are verified; Safari and Firefox remain unverified.

## ADR 008: Layout-focused presentation and style ownership

Global styles own the reset and semantic tokens. Shared primitive, application-shell,
and workspace styles are separate files; the storefront owns its presentation CSS.
The landing page uses code-native decorative artwork, avoiding external asset
dependencies. Dashboards display navigation cards rather than fabricated metrics.
Tables, charts, search, and other business interactions remain feature-milestone
work. Original branding assets, exact fonts/tokens, and mobile dashboard designs
remain review dependencies. No new packages were added in M01.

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

## ADR 009: M02 memory-only bearer sessions

M01 was explicitly approved; the user reassigned authentication and role access
to M02. Verified contracts come from backend `src/auth/router.ts`,
`src/auth/service.ts`, `docs/api/B02.md`, and its B02 authentication decision at
backend commit `3b14e4f`, inspected locally without changing backend files.
These resolve the stale public collection's unversioned login example and
incorrect unauthenticated profile marker. Login is `/api/v1/auth/login`, and
`/api/v1/me` requires bearer authorization. Public registration creates only a
customer; staff/seller provisioning is not a frontend capability.

Each app store owns an isolated memory-only credentials instance, supplied as
the thunk extra argument. Generic shared transport accepts bearer credentials
and a recovery callback; feature-owned auth code handles the verified refresh
contract. Tokens never enter RTK Query results, Redux state, browser storage,
or URLs. Redux DevTools is disabled because auth action arguments can contain
passwords. RTK Query exclusively caches the remote current-user profile.
App owns session-provider composition and resets API state across account changes.

401 recovery serializes refresh, consumes the refresh token locally before
sending it, retries a protected request at most once, and fails closed after
uncertain outcomes. A credentials revision prevents late refresh responses from
restoring a signed-out session or clearing a newer login. Backend rotation
invalidates preceding access tokens and refresh reuse revokes the session family.
No automatic refresh-token retry is safe under that contract.

Full page reloads intentionally require sign-in. Durable browser sessions need
an approved server-side/BFF solution; backend cookies are not supported. Seller
entry accepts `customer` or `seller`, then requires an approved seller record
with `canSell: true` from `/api/v1/sellers/me/capabilities`. The backend preserves
the customer role on seller approval; a global role alone does not establish
selling eligibility. Admin routes require `administrator`; other staff roles
do not acquire admin access by inference. Frontend guards control navigation;
the backend remains responsible for all actual authorization.

## ADR 010: Local API proxy and test isolation

The user supplied `http://localhost:4000/api/v1`. Endpoint definitions retain
their version prefix and the public config default is now `/`, superseding ADR
003's placeholder. Vite development proxies `/api/v1` to the loopback backend
origin, because that backend does not define browser CORS. Production hosting
must configure an equivalent same-origin reverse proxy or an approved CORS
policy. Vite preview does not proxy real APIs. No private backend configuration
is copied to the frontend.

MSW rejects unhandled unit-test network traffic; Playwright intercepts every
API request. Synthetic role/session fixtures are separate from supplied raw
Postman examples. Existing layout tests now authenticate and verify that reload
returns protected routes to sign-in. The supplied untracked execution prompt is
excluded from Prettier like the existing raw reference resources, preserving its
original contents while allowing application quality checks to run.

## ADR 011: M03 live catalogue and URL state

M02 was manually tested and approved by the user and PR #4 was confirmed merged.
M03 starts from approved main `e06f3e3`. The backend's implemented B04 router,
validation, service, repository and API documentation define the contracts.
Read-only local responses confirmed category/product field types and media shape.

Storefront categories now come from the active-category endpoint, replacing M01
UI placeholders. Slugs resolve to real category UUIDs; an unknown/unavailable slug
does not fall back to an unfiltered query. `/shop` and `/categories/:slug` own
shareable search/filter/sort/page URL state. Forms use React Hook Form/Zod, with
new defaults only after committed URL changes, not late category responses.
Search is submitted explicitly and matches product names, as the API documents.
Mobile filters use a native disclosure that preserves form contents while closed;
the desktop sidebar stays open. Category navigation scrolls within its own bounds
when the backend supplies many names, instead of widening the page.
Brand, colour and size are exact metadata filters. Price input uses NGN decimal
strings converted to integer minor units without floating-point multiplication
of the fractional part. Changing filters/sort resets pagination.

Use the backend page/limit/hasMore fields without inventing total pages, counts,
facet counts, ratings, discounts or delivery charges. Default listing size is 12;
supported URL limits follow the verified 1–50 contract. The homepage requests
eight newest products. Product-detail screens, cart and mutations remain M04+.

The listing has no thumbnail identifiers. Cards near the viewport request the
verified product endpoint only for image metadata, caching only that metadata in
the single RTK Query service. Images use verified public image routes, with
loading/failure placeholders. This avoids invented IDs and offscreen metadata
requests, but still creates extra reads for visible cards; backend thumbnail
references are a performance follow-up before scaling. No reference screenshots
or fabricated product photographs are embedded in the application.

## ADR 012: M04 product details and backend baskets

M03 was explicitly accepted and merged. M04 uses the implemented B04/B05 routes,
validators, services and API documentation, not guessed collection examples.
Product DTOs expose images, descriptive colour/size metadata, price and stock;
there is no selectable-variant contract. Product detail and basket are separate
feature modules with small public exports. The single RTK Query API owns product
and basket server state, including versions, prices, availability and subtotals.

App composes per-store basket credential routing alongside bearer credentials.
The basket vault holds only IDs, a one-time guest secret and creation coordination;
it does not duplicate basket contents or versions. Customer basket identity is
obtained with the documented idempotent POST and survives across authenticated
visits on the server. Guest identity creation is serialized and never automatically
retried; a lost creation response cannot recover its secret. An empty guest basket
page does not create a backend basket until the user adds something.

Guest credentials remain in memory under the approved browser-session policy.
Reload ends guest access; the UI explains this and offers sign-in followed by an
explicit transfer. Durable guest access needs a reviewed server-side integration
and backend retention policy. No guest/access/refresh token is written to browser
storage, Redux results, URLs, fixtures or logs. Malformed creation errors are
redacted before entering Redux because a partial response can contain its secret.
Only synthetic tokens/images are used in automated fixtures.

Guest requests suppress bearer headers and bypass bearer refresh/revocation on
guest failure. Transfer uses customer bearer authorization with the guest secret
assembled privately in its JSON body, never in Redux mutation arguments. Guest
items can be inspected and corrected before transfer without mixing credentials.
Login/logout clear customer routing and reset API state; revision checks prevent
late identity responses restoring an obsolete customer context.

## ADR 013: Basket intent, recovery and account lifecycle

Add reads the current basket and converts the selected increment into the absolute
quantity required by the backend. Set/remove/merge send expected versions and a
fresh Idempotency-Key for each new intent. Prepared requests are retained locally
after uncertain outcomes; explicit retry reuses the exact body/key instead of
recomputing quantities against a possibly committed result. No optimistic subtotal,
stock reservation, automatic merge or blind mutation retry is introduced.

Definitive conflicts refetch server state and require a newly intended action.
Changed prices require explicit acceptance; price acceptance can include a reduced
quantity when stock also changed. Hidden/unavailable items disclose no name/price
and remain removable. Subtotals come from the server; canQuote is only a current
eligibility snapshot, not permission to skip M05 checkout revalidation.

Transport credential revocation notifies app session composition so an expired
private request cannot leave a stale signed-in UI. A failed profile lookup is
distinguished from a real guest session: basket actions pause and offer account
retry instead of silently changing owners. New pathname navigation scrolls to the
top and focuses the main landmark. Query-only changes and POP navigation preserve
their own position behavior; this prevents entering a detail/basket page halfway
down the previous listing.

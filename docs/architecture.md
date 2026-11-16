# M00 architecture decisions

Status: implemented for review, 2026-11-08.

## M10: exact seller finance and payout account recovery

M09 was accepted and merged in main `e8accce`; the user explicitly authorized
M10. A seller-finance feature injects only verified seller B09 endpoints into the
single RTK Query API. Private cache keys include account/seller scope; DTOs strip
extra metadata and reject mismatched ownership, IDs/cursors or invalid amounts.
No server balances are reconstructed from paginated entries or copied to slices.

Aggregate decimal strings remain strings in cache and format through BigInt.
Bounded source/payout numbers convert directly to BigInt for formatting; no money
passes through floating-point arithmetic. The overview reuses actual statement
balances, not guessed monthly counts/charts. UUID pages are not labelled latest
or chronological. Provider modes and independent payout accounting flags remain
visible during review/reversal. Only safe event names are retained for audit UI.

Bank setup is a separate approved-seller finance route linked from settings, not
a seller-profile or identity edit. RHF/Zod owns local input; confirmation creates
a stable body/key. Pending uncertain state locks new submissions and offers exact
replay or deliberate discard only after an explicit current-account read/review.
Replay of a superseded request is not treated as replacing the newer account.
A confirmed mutation followed by read failure only offers read recovery. Mutation
state resets after settling; Redux DevTools remain disabled, no account number is
persisted/logged, and no new dependency is introduced. Navigation/reload loses
prepared retries, so current-account review precedes any new submission.

Seller payout creation, finance approval and reconciliation remain unavailable.
No bank directory, statement export, dashboard metrics endpoint or provider call
is invented. Existing seller shell, tokens, semantic fields and narrow layouts
remain in use; the prototype area switcher is excluded.

## M09: seller portions and preparation

The user approved M08 and authorized M09, starting from main `45068eb`. The
seller-orders feature injects only B08 seller routes into the existing RTK Query
API. Account/seller IDs scope private caches; DTOs check portion/item ownership,
and unused private queries expire immediately. No remote data enters slices or
local React state. Confirmation, recovery and busy state remain local.

No seller-detail endpoint exists. Details select from the current list query;
links retain its cursor through navigation/reload. Missing portions direct users
to browse the list without automatic page crawling or customer/admin queries.
URL status filters apply to the current page and never imply global counts.
Original item values are shown; financial dashboards and earnings remain M10.

Confirmation captures the current version. Only processing and ready_for_handoff
with seller_ready are submitted. Server receipts followed by current reads own
status. No optimistic writes or blind replay: failures lock changes until explicit
refresh and review. Customer pickup/shipping, cancellations, returns and contacts
are read-only where supplied or explained as unavailable. No prototype area
switcher or invented authorization is added.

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

## ADR 014: M05 quotes, order reservations and payment authority

M04 was explicitly approved and PR #6 merged at `89af114`; M05 starts from that
approved main. The checkout feature injects verified B02 address, B05 quote,
B06 order and B07 payment endpoints into the existing RTK Query service.
The storefront area owns a minimal branded checkout shell matching the reference
checkout header; business forms and summaries remain in the checkout feature.
The backend source and its API documents are authoritative, not raw collection
examples. Saved addresses are optional: a typed one-off delivery address is sent
with the quote, while configured pickup omits it entirely. Address creation is
explicit and non-idempotent; it is not automatically retried after uncertainty.

All displayed final totals, fulfilment snapshots, stock holds, expiry and payment
state come from the server. Quote creation does not reserve stock. Order creation
atomically revalidates the quote and reserves stock; the UI always GETs that order
after creation/replay because creation receipts are historical. COD is disabled.
Uncertain quote/order requests freeze their prepared body/key for explicit retry.
Payment initialization uses one per-order key in store-local memory; uncertain
responses do not generate another key/reference or imply a second charge.
Verification is explicit to respect the backend's shared 30-attempt rate limit.
Callback reference fields only populate verification input; callback status never
changes payment state. Only a fresh backend paid order can expose receipt access.
Closed orders can still reconcile a reference for late-payment review. Cancellation
is deliberate, versioned and followed by a fresh read, even after failure.

## ADR 015: Guest checkout isolation and provider handoff

App composes a store-local checkout credential vault, containing guest order
secrets and payment operation keys only. Remote order/payment/receipt state lives
only in RTK Query. Guest order creation uses the basket secret; subsequent order,
payment and receipt requests exclusively use X-Order-Token. Transport suppresses
Bearer and bearer-refresh handling for either guest credential header. No tracking
secret reaches Redux arguments/results, URLs, browser storage, logs or fixtures
containing real accounts. Parsing errors are sanitized before returning to Redux.
The non-secret `guest=1` URL flag selects guest routing, even when signed in.
Account changes clear customer keys and reset API caches; local flows remount by
owner. Guest credentials remain usable independently within the same app store.

Hosted checkout opens in a separate tab so the original memory-only guest session
survives. Only HTTPS checkout.paystack.com URLs without credentials/ports are
rendered; fake and unrelated URLs cannot become payment links. No card fields or
provider secrets exist in the frontend. Fake and Paystack test responses/receipts
are explicitly labeled, including direct recovery of a paid order.

Full reload still ends guest access and customer authentication. Signed-in buyers
can recover their server order by URL after re-login and manually verify a retained
reference. Payment initialization keys are not durable: after reload a new key may
conflict with the existing intent. Do not bypass this with another payment or
localStorage. Durable checkout recovery requires reviewed server-side session/key
support. Keep an uncertain checkout open; prepared quote/order requests are local
to that mounted checkout and lost on navigation/reload. Production readiness still
requires actual Paystack sandbox acceptance, callback configuration, supervised
workers/webhooks and commercial delivery/address review.

Vitest keeps per-file isolation but caps concurrent jsdom/coverage workers at two.
Nine simultaneous environments caused an existing catalogue assertion to miss its
deadline on this machine. Bounded concurrency avoids resource contention without
changing that test, its assertions or its deadline. The two long checkout journeys
have explicit 15-second deadlines; shorter tests retain the standard deadline.

## ADR 016: M06 known-order tracking and an explicit history dependency

M05 was accepted by the user and merged in PR #7 at `3bde5db`. M06 reuses checkout's
existing owner order and receipt queries; the shared receipt presentation is a
small checkout public export. The orders feature injects verified B08 fulfilment
reads into the same RTK Query API and uses the checkout credential bridge for
guest order-token routing. No duplicated order store, guest credential or payment
contract is introduced. App composes routes; the storefront owns navigation.

There is no implemented customer order-list endpoint. `/orders` therefore offers
known-ID lookup and explicitly reports unavailable history. No seller/admin API,
notification feed, mock list or browser history cache is promoted to a complete
purchase history. Delivery/pickup status and server estimates are distinct from
the immutable paid status; a fulfilment failure does not imply payment failure.
Failed tracking refresh hides stale delivery progress. No arrival guarantees,
courier data or unsupported fulfilment mutations are inferred from screenshots.

## ADR 017: M06 HTTP support, cursor precision and deliberate recovery

The support feature implements verified B11 HTTP fallback contracts with no new
dependency. Customer-only UI avoids exposing staff shared-queue functionality;
guest order/basket credentials cannot authorize chat. Automatic thread/order
association is unsupported; customers may include order IDs in ordinary messages.
Create/send/reopen bodies contain only verified fields. Plain-text RHF/Zod forms
enforce backend length/content rules and React renders escaped text.

RTK Query infinite queries own thread/message pages. Message IDs and offsets stay
decimal strings, validated within uint64, compared using BigInt and deduplicated
by persistent ID in a derived view. No duplicate server-state slice/local array is
maintained. Account-scoped query arguments, session resets and component keys
isolate users and local drafts. Unknown/malformed responses are rejected and
errors redacted before returning to Redux. Explicit refresh refetches loaded
pages, while nextCursor loads remaining history. There is no background polling.

Thread/message creation uses a stable clientId and exact prepared body for manual
retry after uncertainty; text remains locked until recovery. Reopen is versioned
and always invalidates/refetches the thread, including on uncertain failure. Do not
blindly retry a versioned mutation. A saved-message acknowledgement only proves
server acceptance, never delivery or reading. No timestamps, online presence or
read indicators are fabricated. Prepared intents remain local to the mounted
conversation; navigating away or reloading loses them. The UI says to keep an
uncertain conversation open. Durable recovery and push updates need reviewed
server/session integration.

## ADR 018: M07 separates seller onboarding/settings from approved operations

M06 was accepted and PR #8 merged at `7b244d1`. B03 application/profile/status
contracts are authoritative. App adds authenticated `/seller/apply` and seller
settings routes outside RequireSellerApproval, while retaining that guard around
the existing overview and all operational sections. Customer/seller role access
still wraps both route groups. This lets applicants recover status and read their
settings without incorrectly receiving business permissions. SellerLayout remains
area-owned; the application has an area-owned split introduction/main shell.
Workspace navigation matches the first (overview) item exactly and other sections
by path prefix, keeping Settings active across its nested pages.

The seller-profile feature injects owned GET/POST endpoints into the existing API.
Query arguments include account scope and successful DTOs must match that owner.
The backend enforces ownership/live-session/approval on actual protected actions.
Creation invalidates profile and capability tags; operational guards continue to
refetch capabilities on entry/focus/reconnect. No remote data is duplicated in a
client slice. Authentication changes preserve the existing API reset policy.

Application POST is not idempotent. The backend serializes ownership and uniquely
rejects duplicate applications. The frontend locks uncertain/successful submission
and recovers through owned reads; it does not blindly retry creation. A failed
recovery read pauses the form and offers an explicit retry. Local form state ends
on navigation/reload; a subsequent visit reads the owned application first.

## ADR 019: M07 truthful verification and read-only settings

B03 explicitly defers Dojah, consent/identity collection, uploads and provider
outcomes. Manual approval does not verify identity or change global account roles.
Application and verification pages disclose identity not started/not verified,
including for approved sellers. No identity or payout data is collected and the
disabled verification endpoint is not called. No mock success pretends to be a
real identity integration.

The implemented backend has no seller profile update/resubmit/delete endpoint or
account name/email/dedicated password-change operation. Settings use semantic
read-only values and clear availability text, instead of editable forms with fake
Save actions. Security reuses authenticated account email/verification and links
to the documented email-token password-reset flow. No timestamps, business
registration proof, primary category or address are fabricated from screenshots.

## ADR 020: M08 owned seller catalogue and deliberate stock writes

M07 was approved and PR #9 merged at `8374d38`. App composes product list/new/edit
and inventory routes within the existing approved seller shell. The seller-catalogue
feature owns forms, private DTOs and injected endpoints; existing public categories
and shared UI/tokens are reused. Account and seller IDs scope query caches; private
DTOs must match the seller and requested product. Backend approval/ownership checks
remain authoritative on every operation, including after suspension.

One RTK Query API owns server state. URL state owns cursors/low-stock filtering;
local React/RHF state holds drafts and immutable prepared operations. Lists are
cursor pages, with page-local inventory counts and no speculative totals.
The controlled low-stock checkbox commits URL navigation synchronously to prevent
native checked-state rollback while the router transition is pending. Monetary
strings allow at most two decimals and convert whole/fraction digits separately to
integer minor units. Full replacement cannot silently write stock/publication or
owner fields. Only administrator publication is implemented by the backend; seller
content/media edits deliberately return to draft. There is no product deletion API.

No optimistic update is necessary. Create and signed stock adjustment keep exact
request keys/bodies for manual replay after network uncertainty. Stock replays may
return historical receipts, so every success is followed by a fresh product read.
Version conflicts and non-idempotent image/content uncertainty block further
changes until refresh/review. Local prepared operations are lost on navigation or
reload; no durable reconciliation is claimed. Seller writes invalidate public
catalogue lists/detail/media as well as owned product caches.

## ADR 021: M08 protected raw-binary product images

The B04 upload contract is raw JPEG/PNG/WebP, not multipart or JSON. Client checks
bound type, size and alt text; decoded format/frame/pixel validation, WebP encoding,
metadata stripping and transactional attachment remain server responsibilities.
No arbitrary remote URL, SVG, filename storage or frontend secret is introduced.
Private image bytes pass through authenticated API transport, with only revocable
blob URLs returned to the query cache. Cache removal revokes previews; account
changes retain the existing API-reset policy. No bearer value appears in img src.
Image removal requires explicit confirmation and both upload/removal respect the
shared product version. Uncertain uploads are recovered through a current image
list; no automatic binary retry risks duplicate attachment.

## ADR 022: M11 manual seller decisions with audit readback

The admin-sellers feature injects four verified B03 operations into the existing
RTK Query API. App composes overview, seller management and manual review routes;
areas retain shell ownership. Private query arguments include the authenticated
administrator account. Cache expiry and the existing authentication reset prevent
private records carrying across users. Profile and audit versions normalize
bounded numbers/canonical decimal strings; requested IDs, page order/cursors,
receipt identity/status/version and ordered audit versions are checked at runtime.

Overview counts and URL status filters cover only the returned cursor page of up
to 50 records. No global totals, search, submission date or identity results are
inferred. The verification route names the manual application workflow explicitly.
Identity remains not_started and approval never grants staff roles or publication.

A required acknowledgement precedes a separate confirmation. Only lifecycle-legal
status/reason/version fields reach the strict PATCH body; self-decisions are
blocked locally and remain backend-authorized. There is no optimistic update,
idempotency key, persisted decision or automatic replay. Errors and uncertain
receipts lock further decisions until explicit refresh of profile and history.
Both reads must agree before a new review; version barriers keep forms behind
rendered current data. Success requires fresh profile plus the committed audit
version/status. Permission loss hides the profile, including contact information.
Decisions invalidate admin and affected seller/public caches. Audit timestamps
come from source records and are displayed in Lagos time. Tests use only synthetic
fixtures and isolated stores/routers; no live decisions or identity calls run.

## ADR 023: M12 known-order company operations and physical returns

M11 is accepted and merged on main b7de179. The admin-operations feature owns
B06/B08 read DTOs and strict confirmed operations. App composes order, delivery,
selected-order cancelled/ready-for-pickup and returns routes inside the existing
administrator shell. No backend global order/delivery queue exists. Known-ID
lookup supplies details; a real cursor-paginated returns queue links request IDs
to their owning order progress. Filters/counts are explicitly current-page state
in URLs, and return detail links preserve the queue cursor/status.

One RTK Query API owns private server records, keyed by administrator account and
requested IDs; unused private queries expire immediately and the existing account
reset remains authoritative. Runtime schemas check IDs, page order/cursors,
bounded normalized versions, safe integer money, receipt identity/version/status
and profile/progress membership. Private contacts disappear on a read permission
failure. NGN uses BigInt whole/fraction display to preserve every minor unit.

RHF/Zod holds drafts; local immutable operations hold explicit confirmation and
memory-only request-creation replay. Acknowledgement requires current records and
operational evidence. Non-idempotent status/review/inspection writes never replay;
all errors lock actions until explicit reads and fresh review. Successful receipts
require current order/progress readback. A rendered-revision barrier prevents
interaction with old props after readback. Request creation alone may manually
replay an identical key/body after uncertainty; it never silently generates a new
key. Navigation loses the saved replay. No optimistic stock/payment update exists.

Paid snapshots/payment state stay separate from portion fulfilment. Server checks
eligibility, elapsed return windows, claimed quantities, stock restoration and
refund allocation; the UI does not reconstruct remaining entitlement or financial
settlement. Request-line/evidence reads are absent, so review explicitly requires
external operational records. Physical inspection records received disposition;
missing goods cannot initiate refunds. Refund/provider reconciliation, late money
and payout recovery remain finance dependencies. Mutations invalidate operational,
seller orders/stock/earnings and public catalogue queries.

## ADR 024: Staff catalogue, maker/checker finance and bounded reports (M13)

Administrator catalogue reuses the verified product editor through an explicit
administrator scope. Company creation cannot supply a seller ID; administrator
reads/edits retain each product's real ownership. Seller ownership checks remain
strict. Publication holds an immutable versioned confirmation. Acknowledged
product receipts establish a version/publication floor for subsequent readback.
Categories use a separate invalidation tag and only the active public directory;
there is no invented inactive-category or deletion endpoint.

Finance has its own role-guarded workspace. The same account-scoped RTK Query API
owns all records. Administrators initiate payouts/change commission; finance
reviews banks, payouts and recovery approval ceilings. The backend enforces a
different requester because payout reads omit requester identity. Masked bank
projections are the only banking records shown. No full bank number is collected.
RHF/Zod drafts and immutable confirmations precede each write. Confirmed receipts
and subsequent observed versions establish readback floors; stale or uncertain
outcomes lock writes until explicit refresh/review. Only payout creation supports
manual identical-key/body recovery, in memory, without a new reservation. Original
reference reconciliation is a separate confirmed attempt, never a polling mutation.

Reports require explicit provider and UTC bounds, with URL-owned filters/cursors.
Signed decimal-string money uses BigInt display, never floating-point aggregates.
Server totals describe the whole result independently of JSON pages. CSV preserves
the complete server-generated, formula-neutralized payload and its 5,000-row bound;
it is never reconstructed from a visible page. Balances are current positions,
with observation time, rather than historical date-period balances. No remote
records are duplicated in client slices and no unsupported business metrics exist.

## ADR 025: Shared staff support and explicit content/audit boundaries (M14)

Keep owner-only support thread reads unchanged. New account-scoped staff queries
accept the backend's shared queue and reuse existing plain-text history/send
contracts through a data-only public export. A separate support-role shell is
limited to `/staff/support`; administrators use their own shell. Assignment and
close/reopen are immutable reviewed versioned operations; stale/unknown outcomes
lock further writes until authoritative reads. Replies alone retain exact clientId
recovery in memory. UUID pages and exact uint64 message history remain distinct.
No websocket dependency or optimistic delivery/read state is introduced.

Administrator content owns RHF/Zod drafts, safe server records and explicit
confirmations. Banner replacement is versioned; review moderation enforces content
reasons independently of rating. Campaign creation retains exact clientId/content
recovery, while dispatch freezes the backend audience once and reads current
metadata. There is no campaign directory or saved-content read; known-ID lookup
and an operational content-retention explanation replace invented records. Hard
suppression requires explicit irreversible-effect review and has no blind recovery
when its outcome is unknown. Email metadata never enables payload access or resend.
Public promotions read the public published projection, use internal typed targets
and server image paths, and invalidate alongside administrator content changes.

One RTK API owns server state, keyed by account and resource/cursor; private unused
queries expire immediately and account reset remains authoritative. URL state owns
page/filter/navigation, local state holds confirmations/receipts/replay only. Forms
use shared tokens and semantic primitives; hostile text is escaped by React and
HTML/unsafe control inputs are rejected. No generic backend error or email payload
is rendered. General audit and staff-management pages disclose missing contracts
and link to existing resource histories rather than simulating completeness.

## ADR 026: Release verification and deferred business-route bundles (M15)

Business pages use React lazy boundaries while the per-store SessionBoundary and
one RTK API stay stable. Public storefront entry points export only public shell
content, preventing page-barrel imports from eagerly loading staff screens.
Navigation focus is inside the Suspense boundary so it runs after the destination
commits; import failures reach the existing route error boundary. API errors do
not become chunk errors and uncertain operation semantics remain unchanged.

The production manifest supplies a full static entry-graph gzip budget and largest
chunk bound; counting only the entry file would hide shared dependencies. Browser
checks verify staff chunks stay deferred and record local timing separately from
staging performance. No fictitious provider/server latency claim is made.

Release suites add pinned axe and real Firefox/WebKit engines, exact role/expiry/
refresh-failure/privacy checks, existing upload/payment/error flows and a source
reference matrix. Source inventory has 89 PNGs against a requested 90: all supplied
files are mapped with limitations and linked test evidence, but no nonexistent
90th row is invented. Automated accessibility findings/incomplete checks do not
replace assistive-technology or physical device acceptance. The brand mark is a
non-text decorative SVG so label-in-name matches the visible wordmark.

Local live-backend verification is a fixed unauthenticated loopback GET allowlist,
with sanitized status-only evidence, no credentials/mutations/process startup.
Staging is unavailable by user confirmation. Reviewable hosting templates and
runbooks document cache, SPA/API, headers, rollback and uncertainty boundaries;
no deployment or provider effect is performed and no production-ready claim exists.

## ADR 027: Development-only Redux lifecycle monitoring (M15 review)

The user requested connecting the Chrome Redux extension. Vite's development
flag is exposed centrally by shared config; configureStore enables DevTools only
for development. Production builds keep the connection disabled. Rather than
trying to enumerate every sensitive field across features, allowlisted monitor
snapshots expose action type, endpoint name and query/mutation status only.
Snapshots omit all arguments, payloads, errors, headers, response bodies, cache
keys and future slices. The application store is not mutated by sanitization.
Trace capture is off, history is bounded to 50 entries and only pause controls
are enabled; replay/dispatch/import/export/persistence are unavailable.

This supersedes the earlier blanket DevTools prohibition for local development.
Tests check synthetic nested secrets/private keys never pass through, source
state/actions remain intact, and configureStore receives monitor options only in
development. A separate local browser check verified the real extension compose
hook is invoked by the development page. No runtime dependency is added.

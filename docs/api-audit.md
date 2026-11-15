# API audit

## M10 seller earnings, payout reads and bank submissions (2026-11-15)

Inspected implemented B09 router/service/validation/provider types and API policy.
Only current verified customer/seller bearer plus approved seller profile grants
seller access. Guest/order tokens are rejected; ownership is enforced server-side.
No provider, seed, collection, worker or private environment was executed/read.

| Operation              | Verified contract                                                                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Statement              | GET `/api/v1/seller/earnings?after=:entryUuid`; own statement, all source positions/recoveries, at most 50 UUID-ordered entries and nextCursor |
| Payout list            | GET `/api/v1/seller/payouts?after=:payoutUuid`; own UUID-ordered records, at most 50, items/nextCursor                                         |
| Payout detail          | GET `/api/v1/seller/payouts/:id`; owning approved seller; record plus up to 100 ordered events                                                 |
| Current bank           | GET `/api/v1/seller/bank`; items of current own masked bank submissions                                                                        |
| Submit bank            | POST `/api/v1/seller/bank`, Idempotency-Key; strict bankCode/accountNumber/accountName; 201 bank verification state                            |
| Unavailable to sellers | Payout creation/approval/reconciliation, bank approval, finance recovery decisions, commission configuration                                   |
| Missing contracts      | Dashboard metrics/chart/global counts, chronological payout sort, bank directory and statement download                                        |

All responses use data/meta.requestId and no-store. B09 shares 60 attempts/user
per 15 minutes. Cursors are optional UUIDs; no arbitrary search/status/date/limit
parameters are sent. Client query arguments include account and seller IDs, DTOs
validate ownership, page ordering and cursor consistency, and unused private
queries expire immediately. Extra projection/provider details are stripped.

Aggregates and signed ledger fields are canonical decimal integer strings.
BigInt formats them without Number conversion, truncation or floating-point
rounding. Per-source/payout monetary values are safe bounded integer minor units;
payout amounts are 100000–50000000 NGN minor units. Statement totals span all
source data independently of ledger pages; delivery is excluded from seller net.
Seven elapsed days after delivered/collected and unresolved return/refund holds
govern eligibility. Reservations/recovery offsets remain server decisions.

Provider fake/paystack_test/paystack_live is displayed explicitly. Payout statuses
requested/approved/submitting/pending/succeeded/review/rejected/failed/abandoned/
blocked/reversed are separate from submitted/settled/restored accounting flags.
A later review cannot be presented as release of previously paid funds. Payout
detail event names are shown; raw details, recipient codes and provider payloads
are omitted. No frontend transfer initiation/reconciliation endpoint is called.

Bank code is 3–12 digits, account number exactly ten digits, trimmed name 2–150.
Full account number is sent only in the POST body; responses expose lastFour,
submitted/resolved names, nameMatches, current, provider, status and numeric
version. Verified is not finance-approved or identity-verified. Submission replaces
the current record; existing submitted transfers keep their bank snapshot.
Identical body/key replay returns current state of the earlier submission, even
when it is no longer current. Uncertain retries are explicit and identical;
confirmed submission followed by a failed read never offers mutation replay.
Form/prepared input stays memory-only, mutation state resets after settlement,
and browser storage/logs/URLs never receive full account numbers.

Errors include INVALID_INPUT/AMBIGUOUS_CREDENTIALS (400), UNAUTHENTICATED (401),
FORBIDDEN (403), NOT_FOUND (404), SELLER_NOT_APPROVED/IDEMPOTENCY_CONFLICT/
LEDGER_INCONSISTENT (409), RATE_LIMITED (429), PAYOUTS_NOT_CONFIGURED/provider
uncertainty (503) and safe 500s. Raw errors are redacted. Live beneficiary checks,
finance approval, actual transfers/fees, webhooks/email and staff reconciliation
remain separate acceptance gates; synthetic tests establish none of these.

## M09 seller orders and preparation (2026-11-15)

Verified B08 router/validation/service and B05/B06 snapshot construction in the
supplied backend. No collection, backend service, seed or worker was run. Verified bearer and
approved seller profile required for customer/seller accounts; other portions 404.

| Operation      | Contract                                                                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owned portions | GET `/api/v1/seller/orders?after=:uuid`; at most 50 ascending portion IDs, items/nextCursor; parent payment status paid                               |
| Prepare        | PATCH `/api/v1/seller/orders/:suborderId/status`; strict status/expectedVersion/reasonCode; response suborderId/status/version                        |
| Detail         | No standalone seller route; list snapshot provides portion/seller IDs and original item names/product IDs/quantities/unit prices/line totals/subtotal |
| Unsupported    | No seller contact, parent-order access, seller returns, cancellation, shipping/delivery or customer-pickup mutation                                   |

Seller actions: paid → processing → ready_for_handoff with seller_ready reason.
Only administrators record shipped/delivered/ready_for_pickup/collected; cancelled
portions are read-only. Parent payment remains paid after fulfilment cancellation.
List does not supply fulfilment kind/estimate, contacts or dates. Do not fill gaps
using customer/admin routes. Status filtering is current-page client navigation;
only the optional UUID cursor is supported by the list API.

List versions may be canonical decimal strings from the raw SQL projection or
numbers; the client normalizes only validated uint32 values to numbers.
expectedVersion is integer 1–4294967294; the numeric receipt increments exactly once. No
transition idempotency-key contract exists. Uncertain results require a current
read and review, never automatic replay. Reads/mutations share 60 attempts per
15 minutes; responses are no-store. No polling is added. Extra SQL projection
metadata is stripped; seller, item ownership and portion identity are checked.

Errors include INVALID_INPUT/AMBIGUOUS_CREDENTIALS (400), UNAUTHENTICATED (401),
FORBIDDEN/SELLER_NOT_APPROVED (403), NOT_FOUND (404), STALE_FULFILMENT_VERSION/
INVALID_FULFILMENT_TRANSITION/ORDER_NOT_FULFILLABLE/CANCELLATION_PENDING (409),
RATE_LIMITED (429) and safe 500s. Cancellation/failed-delivery reviews block
preparation even though seller lists do not expose those underlying requests.

## M08 seller catalogue, images and stock (2026-11-14)

Inspected B04 API documentation and implemented catalogue router/validation/
service/repository/images, including current reservation-aware stock bounds.
No collection, seeding, backend write or credential configuration was executed.
All paths below are relative to `/api/v1`; protected routes require a current
verified bearer and approved seller, rechecked server-side on each operation.

| Operation    | Verified contract                                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Categories   | Existing public GET `/categories`, active categories                                                                       |
| Owned list   | GET `/seller/products?after=:uuid&lowStock=true\|false`, at most 50 owned products ordered by ID; items/nextCursor         |
| Owned detail | GET `/seller/products/:id`, owned projection plus images; others/missing 404                                               |
| Create       | POST `/seller/products`, strict content body and Idempotency-Key; 201 draft, stock zero                                    |
| Replace      | PUT `/seller/products/:id`, complete content plus expectedVersion; 200, returns to draft                                   |
| Stock        | PATCH `/seller/products/:id/stock`, delta/expectedVersion/reasonCode plus Idempotency-Key; productId/stock/version receipt |
| Upload       | POST `/seller/products/:id/images?alt=:text&expectedVersion=:version`, raw JPEG/PNG/WebP; 201 metadata/productId/version   |
| Preview      | GET `/seller/products/:id/images/:imageId`, protected owned WebP bytes including drafts                                    |
| Remove image | DELETE `/seller/products/:id/images/:imageId`, JSON expectedVersion; 204, returns to draft                                 |
| Unsupported  | No product delete, seller publication, stock ledger read, variant, notification or reservation-total API                   |

Content includes categoryId UUID, trimmed name/description/brand/colour/sizeMetadata
(1–150/5000/80/80/80), priceMinor integer 1–1e12 and lowStockThreshold integer
0–1e9. Stock delta is a nonzero integer ±1e9; reasons restock/correction/damage.
expectedVersion is 1–4294967294. All mutations increment shared product version.
Only administrator publication is available; stock-only changes preserve it.

Create/stock keys are 8–80 ASCII alphanumeric/underscore/hyphen. Identical replay
is safe; changed bodies conflict. Stock replay is historical and requires a fresh
read. Current service checks active reservations against the stock upper bound;
available stock cannot become negative. Public/private catalogue/media are no-store.

Upload limit is 5 MiB and 16 million decoded pixels, single-frame JPEG/PNG/WebP,
MIME matching decoded format. Server Sharp normalizes orientation, strips metadata
and re-encodes WebP within 2048×2048, with at most eight images. Filename/remote URL
input is not supported. Stored metadata includes contentHash; upload receipt has
productId/version instead of the detail-only hash field. Client validation is
convenience, never proof of server acceptance or safe decoding.

Errors include 400 INVALID_INPUT/INVALID_CATEGORY/INVALID_IMAGE, 401
UNAUTHENTICATED, 403 FORBIDDEN/SELLER_NOT_APPROVED, 404 NOT_FOUND, 409
STALE_PRODUCT_VERSION/IDEMPOTENCY_CONFLICT/STOCK_OUT_OF_RANGE/VERSION_EXHAUSTED/
IMAGE_LIMIT_REACHED/IMAGE_IN_USE, 413 BODY_TOO_LARGE/IMAGE_TOO_LARGE,
415 UNSUPPORTED_IMAGE_TYPE, 429 RATE_LIMITED and safe 500s. Create and stock buckets
allow 100 attempts/user/15 minutes; uploads 30, Retry-After 900. UI sanitizes errors
and never displays raw response data. Deletion/publication remain outside scope.

## M07 seller application/profile/settings (2026-11-14)

Inspected implemented `sellers/router.ts`, service/repository and B03 API document,
plus B02 account/reset routes. No collection, seeding or identity provider was run.

| Operation         | Verified contract                                                                                                                                                          |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apply             | POST `/api/v1/sellers`, current verified customer/seller bearer; individual sellerType/displayName/phone or business plus businessName; strict body; 201 owned application |
| Profile           | GET `/api/v1/sellers/me`, own application; 404 NOT_FOUND means absent; id/userId/sellerType/displayName/businessName nullable/phone/status/identityStatus/version          |
| Eligibility       | Existing GET `/api/v1/sellers/me/capabilities`; canSell only for approved, identityStatus not_started, identityVerified=false, verificationEnabled=false                   |
| Identity          | POST `/api/v1/sellers/me/verification` is explicitly deferred, 503 IDENTITY_VERIFICATION_DEFERRED; frontend sends no requests or identity data                             |
| Security          | Existing authenticated GET `/api/v1/me` and email-token forgot/reset flow; no dedicated change-password endpoint                                                           |
| Profile mutations | BLOCKED: no seller profile edit/resubmission/deletion or account name/email update route                                                                                   |

Application displayName is trimmed 1–100 characters; phone matches
`^\+?[0-9 ()-]{7,24}$`; businessName is trimmed 1–150 and forbidden for individuals.
Unknown owner/status/role/identity/consent fields are rejected. One application per
owner, no Idempotency-Key contract; duplicate 409 SELLER_EXISTS. Sensitive creates
are limited to 15 per user/15 minutes, with 429 RATE_LIMITED and Retry-After:900.
Other errors include 400 INVALID_INPUT, 401 UNAUTHENTICATED, 403 FORBIDDEN and safe
500s. Client errors are redacted and responses must match the current owner.

Statuses: pending/approved/rejected/suspended. Creation starts pending/version 1
with identity not_started. Manual administrator approval never changes identity
or grants a global staff role. Identity numbers/documents/biometrics/provider and
bank details are not accepted in B03; the UI intentionally has no upload controls.
Store address/category/separate email and profile editing are unsupported. No
admin decision or later seller-business endpoint is exposed by M07.

## M06 orders, fulfilment and customer support (2026-11-14)

Inspected implemented `orders/router.ts`, `fulfilment/router.ts`/service,
`support/router.ts`/validation/service and B06/B07/B08/B11 API documents in the
supplied local backend. No collection requests were executed and no backend file
or private environment was changed.

| Feature  | Verified route and behavior                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order    | Existing GET `/api/v1/orders/:id`, customer bearer or distinct guest X-Order-Token; wrong owner 404                                                                                                            |
| Progress | GET `/api/v1/orders/:id/fulfilment`, same owner; paymentStatus, derived status, portions with version/estimate/completedAt, up to 200 chronological events; 60 operations/15 minutes                           |
| History  | BLOCKED: no implemented customer order-list endpoint or pagination contract                                                                                                                                    |
| Threads  | GET `/api/v1/support/threads?after=:uuid`, own customer threads, at most 50 and nextCursor UUID/null                                                                                                           |
| Create   | POST `/api/v1/support/threads`, clientId UUID + subject 1–150 plain text; 201, same owner/clientId/body replay, changed body 409 IDEMPOTENCY_CONFLICT                                                          |
| Thread   | GET `/api/v1/support/threads/:id`, owner-only customer use, other owners 404                                                                                                                                   |
| Reopen   | PATCH `/api/v1/support/threads/:id`, status=open/expectedVersion; customer cannot assign or close; stale version 409                                                                                           |
| Messages | GET `/api/v1/support/threads/:id/messages?after=0&limit=50`, chronological uint64 decimal-string IDs and nextCursor/null                                                                                       |
| Send     | POST `/api/v1/support/threads/:id/messages`, clientId UUID + body 1–2000 plain text; 201 persisted message; stable author/thread/clientId replay even after closure; new closed-thread sends 409 THREAD_CLOSED |

B11 requires verified/current customer bearer authentication, rejects mixed guest
credentials, limits protected reads/writes to 100 attempts/15 minutes and sends to
30/15 minutes. Plain text rejects angle brackets and control characters except
tab/CR/LF. No attachments/orderId association/message timestamps/agent presence or
read receipts exist in these DTOs. Unknown/malformed responses are rejected; exact
decimal cursors never pass through JavaScript Number. No invented endpoints.

Socket.IO is separately documented at `/socket.io`, websocket transport and
auth.token with acknowledgement/history/rejoin rules. M06 uses the supported
HTTP fallback and explicit refresh; no raw WebSocket assumption, auto polling,
socket SDK, staff assignment, notifications or marketing endpoint is added.
Actual support messaging/fulfilment acceptance remains user review; synthetic
MSW/Playwright tests cannot establish staffing, retention or live socket delivery.

## M05 checkout, address, order and payment contracts (2026-11-14)

Verified the implemented local backend B02 auth/address router/service, B05
basket/checkout validation/service, B06 order router/service and B07 payment
router/service/provider documentation. Backend HEAD is `3b14e4f`; only its
readable source/docs were inspected, never private environment configuration.

| Operation    | Verified contract                                                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Options      | GET `/api/v1/checkout/options`, public; active options/settings, NGN and 900-second quotes                                                        |
| Addresses    | GET/POST `/api/v1/me/addresses`, customer bearer; list or explicit create using recipient/phone/line1/line2/city/state/country=NG                 |
| Quote        | POST `/api/v1/checkout/quotes`, basket owner; basketId/expectedVersion/optionId/address for delivery, no address for pickup; Idempotency-Key, 201 |
| Create order | POST `/api/v1/orders`, basket owner; basketId/quoteId/paymentMethod=online, Idempotency-Key, 201 including replay                                 |
| Read order   | GET `/api/v1/orders/:id`, customer bearer or distinct X-Order-Token; current status/version and immutable snapshot                                |
| Cancel       | PATCH `/api/v1/orders/:id/status`, order owner; status=cancelled/expectedVersion/reasonCode=customer_request; fresh read after uncertainty        |
| Initialize   | POST `/api/v1/payments/initialize`, order owner; orderId and guest email, Idempotency-Key; 200 persisted state/reference/nullable hosted URL      |
| Verify       | POST `/api/v1/payments/verify`, order owner; orderId/reference; server amount/currency/provider/owner/reservation verification                    |
| Receipt      | GET `/api/v1/orders/:id/receipt`, order owner; paid-only JSON attachment, 409 before confirmation                                                 |

Delivery requires selected city, Lagos, NG. Address save has no idempotency
contract; the UI does not automatically retry it. Quote/order creation retries
must preserve their original normalized body/key. Replayed creation is historical;
GET order determines current status. Quotes/order holds each last 15 minutes.
Order creation clears the basket and reserves stock; cancellation does not restore
it. COD is disabled. Payment initialize is one intent per order: a new key is a
conflict, not another safe attempt. Null hosted URL means uncertainty. Verification
may remain pending, return 503 uncertainty or require sticky support review.
Only the server confirms paid; callback query status is never evidence.

Guest quotes/creation use X-Guest-Token; guest order/payment/receipt use exclusively
X-Order-Token. No combined bearer/guest headers or tracking secrets in URLs.
Per-store secret routing is memory-only. One explicit verification at a time
respects the 30-attempt/15-minute owner payment bucket; no automatic polling.
Only HTTPS checkout.paystack.com hosted URLs are rendered. Fake/test modes are
labeled and fake URLs are never linked. No webhook/admin endpoint is exposed.

Local public options read confirmed NGN/four options/900 seconds/once_per_basket.
No real mutation or provider transaction was exercised. Actual sandbox acceptance,
durable guest/checkout recovery and per-order callback routing remain dependencies.
The backend exposes no owner payment lookup, so after reload a retained reference
is needed to verify an existing intent without its memory-only initialization key.

## M04 product and basket contracts (2026-11-14)

Verified implemented catalogue and basket routers, validators, services and B05
API documentation. Product GET `/api/v1/products/:id` supplies validated detail
and image metadata; 404 means unavailable. Descriptive size/colour are not
selectable variants. Basket identity POST `/api/v1/baskets` takes exactly `{}`:
customer identity is idempotent, guest identity returns a one-time secret.
GET `/baskets/:id` returns current version, items, prices/availability, nullable
itemsSubtotalMinor and canQuote. It does not silently acknowledge changed prices.

POST `/baskets/items` sends absolute quantity, expectedVersion and
expectedPriceMinor. DELETE `/baskets/:id/items/:productId` sends expectedVersion.
POST `/baskets/merge` uses the authenticated customer's and source guest's versions
plus guestToken in JSON. These writes require Idempotency-Key; conflicts include
PRICE_CHANGED, PRODUCT_UNAVAILABLE, STALE_BASKET_VERSION and BASKET_LIMIT_EXCEEDED.
Ownership errors, rate limits, consumed guests and uncertain outcomes have explicit
UI recovery. Guest reads/writes use X-Guest-Token without Bearer; merge uses Bearer
without a guest header. Scope labels are client cache routing, never user-ID body
overrides. Only customer accounts own customer baskets, including approved sellers
whose account remains customer.

No checkout/quote/payment endpoint is implemented here. Customer basket durability
is server-backed; guest credentials stay in memory and reload loses access unless
the user first signs in and explicitly transfers items. See ADR 012–013 and M04.
Public read-only local listing/detail checks returned 200 with the documented NGN,
stock and image fields. No real basket or account mutation was executed by tests;
authenticated and guest write/merge evidence remains isolated mock integration
coverage pending the user's manual local acceptance.

## M03 public catalogue integration (2026-11-14)

Verified backend B04 router/validation/service/repository and API documentation.
Public GET `/api/v1/categories` supplies active category UUID/name/slug/version.
GET `/api/v1/products` supports name-substring search, exact brand/colour/size,
categoryId, integer minor-unit price bounds, sort, page and limit. It returns
items/page/limit/hasMore, without totals or facet counts. Inputs and responses
are validated in the catalogue feature; errors have the established safe envelope.

GET `/api/v1/products/:id` supplies image metadata for cards near the viewport;
GET `/api/v1/products/:id/images/:imageId` supplies public image bytes. Hidden or
unpublished records/media return 404. No thumbnail IDs are invented; adding image
references to listings is a backend performance dependency. No detail screen,
cart, mutations, stock filter, fake ratings or delivery estimates are introduced.

Separate read-only local checks returned 200 for category/listing/detail reads
and confirmed actual response shapes. A local browser check rendered three
products and real image bytes through the development proxy, with all non-GET
requests blocked. Unit/browser suites remain fully mocked and isolated from
real APIs. This is local integration evidence, not production acceptance.

## M02 contract resolution (2026-11-14)

The user confirmed the collection is authoritative and supplied local backend
source at `C:/xampp/htdocs/legit-backend-development`. Its implemented router,
service, B02 API documentation and authentication decision at `3b14e4f` resolve
the historical ambiguities below. All auth routes are under `/api/v1`; there
is no unversioned login alias. `/me` requires bearer authorization; logout is
POST without a body and returns 204. Verification resend exists at
`/api/v1/auth/verification/request`. Source establishes input rules, errors,
token rotation and role values. See ADR 009–010 and `milestones/M02.md`.

The local API health endpoint returned 200. The Vite development proxy forwarded
an unauthenticated `/api/v1/me` request and returned the expected 401
`UNAUTHENTICATED`. No real account was created, modified, or authenticated during
frontend verification; authenticated flows use sanitized mocks. Email delivery,
production hosting and durable browser sessions remain release dependencies.

## Historical M00 findings

The [published Postman page](https://documenter.getpostman.com/view/57990507/2sBYHVxfN2)
could not be read through the browsing tool. The existing supplied export,
`api/legit_hair_dev.postman_collection.json`, provides inspectable requests and
saved responses. It identifies as `legit_hair_dev`, Postman v2.1. Confirm that it
is the authoritative TestStore contract; another export is not needed for M00.

Found 271 request examples, 150 distinct method/raw-path combinations (including
sample IDs and query strings), and eight requests without saved responses. These
counts do not imply 150 canonical endpoints. Groups cover accounts/addresses,
sellers/admin, products/categories, baskets, checkout/delivery, orders/returns,
payments, finance, reviews, support, marketing, notifications, health/readiness.

## Findings and dependencies

- Sampled saved registration, product listing, guest order, health, and category responses use top-level `data` and `meta` keys (200/201). This observation is not a universal response schema.
- `baseUrl` is blank; confirm the backend origin before integration.
- Most paths use `/api/v1`; health/readiness use `/health` and `/ready`. Login examples disagree between `/auth/login` and `/api/v1/auth/login`.
- Names and methods sometimes disagree: “get order details” targets payment initialization; “customer sends a support message” uses GET; a recovery-labelled request targets a finance bank path. Guest tracking includes an admin order path. Confirm these before use.
- Saved responses are scenario examples. Confirm error/success envelopes, pagination, monetary types, idempotency, authorization, refresh/cookie/CORS policy, and role permissions per feature.
- Collection presence does not authorize exposing admin, finance, or webhook operations to customers.
- The raw export contains account/scenario and authentication-related examples. Preserve it locally without committing raw bodies, credentials, or fixtures. Later tests need sanitized, approved examples.

M00 creates an empty API service and executes no collection requests. Backend
origin, collection identity/version, conflicting operations, and security contracts
remain explicit dependencies for subsequent milestones.

## M11 verified administrator seller review (2026-11-15)

Read B03.md and src/sellers/{router,service,repository,schema}.ts from the
local authoritative backend checkout at 3b14e4f. All paths use /api/v1 and require
a verified administrator bearer session; other staff roles are not administrators.

| Method/path                            | Confirmed contract                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| GET /admin/sellers?after=:uuid         | At most 50 ascending UUID profiles; data.items and nextCursor. No status/search/size query.                                  |
| GET /admin/sellers/:sellerId           | Current seller profile, not identity-provider results.                                                                       |
| PATCH /admin/sellers/:sellerId/status  | Strict status, expectedVersion and reasonCode. Atomic version increment and audit insertion; no idempotency/replay contract. |
| GET /admin/sellers/:sellerId/decisions | data array ordered by sellerVersion, no cursor/pagination contract.                                                          |

Profile fields are id, userId, sellerType, displayName, nullable businessName,
phone, status, identityStatus (only not_started) and version. Status lifecycle:
pending to approved/rejected; approved to suspended; suspended to approved/rejected;
rejected terminal. Reasons: manual_review, incomplete_profile, policy_violation,
seller_request. expectedVersion is an integer 1 through 4294967294; stored profile
versions may reach unsigned 32-bit maximum. Client accepts bounded numeric or
canonical decimal response versions and sends numeric expectedVersion.

Audit fields: id, actorId, fromStatus, toStatus, reasonCode, sellerVersion,
createdAt (SQL Date serialized as ISO). No submission time, email, address, identity
document/provider proof or free-text reviewer note is supplied. Self-decisions
(userId equals actor ID) are forbidden for all transitions. Stale/repeated writes
return STALE_SELLER_VERSION and do not create another audit row.

Confirmed errors: INVALID_INPUT 400, UNAUTHENTICATED 401, FORBIDDEN and
SELF_APPROVAL_FORBIDDEN 403, NOT_FOUND 404, STALE_SELLER_VERSION and
INVALID_SELLER_TRANSITION 409, RATE_LIMITED 429. Decision limiter is 100 per user
per 15 minutes, Retry-After 900. Unknown response details are redacted. Non-success
or uncertain writes require reads and fresh review, never a blind retry.

Identity collection/provider/results remain deferred; the existing verification
submission returns 503 and is not called. No admin aggregate endpoint exists.
Counts and status filters are explicitly page-local. Approval does not verify
identity, grant staff roles or allow seller product self-publication. M12
operations and M13 catalogue/finance/report endpoints are outside this milestone.
No backend seed, worker, collection or live mutation was executed for validation.

## M12 verified administrator operations (2026-11-15)

Read the authoritative local backend's B06/B08 documentation, orders router,
validation and service, and fulfilment router, validation, policy and service.
All routes are under /api/v1 with a verified administrator Bearer; finance,
operations, support and seller roles do not implicitly qualify. Do not combine
Bearer with guest/order-token credentials. No collection, seed, worker or live
mutation is executed by this milestone.

| Method/path                                | Confirmed request/result                                                                                                                                                                                                                                                                       |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /admin/orders/:orderId                 | Current payment/order status/version plus immutable B06 order snapshot, NGN totals, fulfilment/address and suborders/items.                                                                                                                                                                    |
| PATCH /admin/orders/:orderId/status        | Strict status cancelled/failed, expectedVersion 1..4294967294, reasonCode customer_request/administrative/checkout_failure. Only pending_payment may transition; already-due expiry can commit expired instead.                                                                                |
| GET /admin/fulfilment/:orderId             | orderId, paymentStatus, derived status, portions, requests, first 200 lifecycle events and return policy.                                                                                                                                                                                      |
| PATCH /admin/fulfilment/:suborderId/status | Strict status, expectedVersion, reasonCode and optional trimmed estimate (1�200 chars). Returns suborderId/status/version.                                                                                                                                                                     |
| GET /admin/returns?after=:uuid             | At most 50 ascending UUID requests and nextCursor; no status/search/page-size filter.                                                                                                                                                                                                          |
| POST /admin/returns/orders/:orderId        | Idempotency-Key (8�80 ASCII alphanumeric/underscore/hyphen), suborderId, kind return/cancellation, reason, 1�50 unique productId/quantity lines (1�99 units), optional trimmed exceptionReason (5�200 chars); 201 current request. Exact same key/body replay is safe; changed body conflicts. |
| PATCH /admin/returns/:requestId/review     | Strict decision approved/rejected, expectedVersion and reasonCode eligible/ineligible/exception/cancel_approved; current request result.                                                                                                                                                       |
| POST /admin/returns/:requestId/inspection  | Strict expectedVersion, disposition resellable/not_resellable, reasonCode inspection_passed/damaged/hygiene/missing; current request result. Missing goods fail RETURN_NOT_RECEIVED.                                                                                                           |

There is **no global admin order list, delivery list or individual return read**.
Return details come from their owning order's progress requests. No requested-line
quantities, reviewer/actor IDs, evidence document, submission timestamp or exception
text are exposed on return projections. Do not reconstruct those from the order's
original quantities or invent a provider/payment result. Event details are an
unstructured record; the UI displays only verified event code/link IDs/timestamp.
Policy reports windowDays=7, codEnabled=false and inspectionRequired=true.

Delivery: paid -> processing -> optional ready_for_handoff -> shipped -> delivered.
Pickup: paid -> processing -> optional ready_for_handoff -> ready_for_pickup ->
collected. Admin reason codes are company_update, seller_ready, delivery_confirmed,
pickup_confirmed. A requested cancellation or non-rejected failed-delivery request
blocks portion progress. Completed timestamps start the seven-elapsed-day return
window. Paid order snapshots/payment status remain paid while fulfilment separately
derives paid/in_progress/completed/cancelled. No paid-parent cancellation shortcut.

Request reasons: change_of_mind, wrong_item, damaged, defective, misdescribed,
customer_request; administrators may also use failed_delivery. Normal returns
require delivered/collected; an out-of-window exception needs a recorded reason.
Failed-delivery returns may be created while shipped/ready_for_pickup and require
physical inspection. Approved cancellations restore selected unshipped stock once
and enqueue refund; approved returns await inspection. Only resellable inspection
restores stock; completed received inspections queue refund. Requested/non-rejected
quantities remain claimed; the backend checks remaining quantities and money under
locks. The frontend does not calculate remaining entitlement or refund amounts.

Return projections expose id, orderId, nullable suborderId, kind (including
late_payment), reason, status (requested/approved/rejected/refund_pending/succeeded/
failed/review), version, amountMinor, deliveryMinor, commissionMinor and
sellerNetMinor. Amounts are safe numeric minor units. Portion SQL versions may be
canonical decimal strings; bounded uint32 response versions normalize before
numeric expectedVersion writes. NGN display uses integer whole/fraction formatting.
Refund allocation/queued status is distinct from provider-confirmed succeeded.

Read/write errors include INVALID_INPUT 400, UNAUTHENTICATED 401, FORBIDDEN 403,
NOT_FOUND 404, STALE_ORDER_VERSION, INVALID_ORDER_TRANSITION and B08 lifecycle,
quantity/window/stock/refund-limit conflicts 409; RATE_LIMITED 429. Fulfilment uses
60 attempts per 15 minutes; B06 admin status uses 100. Non-idempotent status/review/
inspection writes are never replayed automatically or by a generic retry button.
Refresh both order/progress and review after stale/uncertain outcomes. Creation
alone retains an immutable same-key manual replay in memory; reload/navigation
loses it, requiring current-request review before another new request.

B08 provider reconcile, late-payment refund and prior-payout recovery routes exist,
but are finance capabilities outside M12. No provider effect, refund success,
email delivery, stock worker, live courier tracking or production authorization is
claimed from synthetic tests. Delivery-option configuration is not a delivery queue.

## M13: B04 administrator catalogue, B09 staff finance and B10 reports

Verified against the local backend's catalogue/earnings/reporting routers,
validation and service implementations, B09/B10 documents and request indexes.
Tests use synthetic fixtures only; no collection, seed, worker, real bank/provider
or live mutation was executed.

B04 administrator products use GET/POST /admin/products, GET/PUT /:id, PATCH
/:id/stock, raw POST/GET/DELETE /:id/images and PATCH /:id/publication. Listing
uses UUID after and optional lowStock=true/false, at most 50 ascending IDs.
Creation always produces a company-owned zero-stock draft and uses an idempotency
key. Full content replacement/images return products to draft; versioned stock
uses a signed delta, restock/correction/damage reason and a retained key. Publication
requires published/expectedVersion and returns ID, publication and next version;
active category, approved seller when applicable and image are backend gates.
POST /admin/categories accepts name/slug; PATCH /:id also active/expectedVersion.
These category writes are non-idempotent. GET /categories returns only active
categories with versions; no inactive listing, deletion or history is assumed.

B09 verified administrator/finance reads: GET /admin/earnings/:sellerId?after,
/admin/payouts?after, /admin/payouts/:id, /admin/commission and /finance/banks.
Statements/payout pages are capped at 50; detail events at 100; masked current
banks at 50 without a cursor. Statement aggregates are canonical integer strings,
positions/recoveries safe integer amounts. Bank numbers/recipient secrets and
payout requester identity are absent from projections.

Administrator-only POST /admin/payouts uses Idempotency-Key and sellerId,
amountMinor 100000..50000000, optional 1..50 unique portion UUIDs. Exact creation
replay returns the current payout. Backend eligibility, seven-day holds, returns,
approved beneficiary and source reservations remain authoritative. PUT
/admin/commission uses sellerBps 0..10000/expectedVersion and affects future
snapshots only; companyBps remains zero, basis excludes delivery.

Finance-only POST /finance/banks/:id/resolve has an empty body and may leave the
review/version unchanged after provider failure. PATCH the bank uses decision and
expectedVersion; approval requires verified/nameMatches/recipient readiness.
PATCH /finance/payouts/:id uses decision/expectedVersion, only before submission
and only by a different requester (SELF_APPROVAL_FORBIDDEN). PATCH
/finance/recoveries/:id also uses amountMinor, between already-applied and target;
response returns ID/approvedMinor and a fresh statement confirms version. POST
/admin/payouts/:id/reconcile accepts an empty body for either staff role, attempts
the existing reference once and respects server leases/backoff. Submitted,
settled and restored flags remain separate from status. No blind write retries.

B10 GET /admin/reports/:kind accepts sales/refunds/commissions/earnings/payouts/
recoveries/balances, exact provider fake/paystack_test/paystack_live, required UTC
Z timestamps at whole-second precision, inclusive from/exclusive to and a positive
range no longer than 31 days. JSON after is an ascending UUID cursor, max 50 rows;
totals cover all matches. Balances ignore range as current source positions,
include observedAt, have no cursor and are bounded to 5,000 rows. Decimal-string
money remains exact. CSV format exports all matches without after, with verified
fixed headers and server formula escaping; >5,000 is EXPORT_TOO_LARGE (balances
REPORT_TOO_LARGE), never a partial download. Reports read persisted postings and
do not trigger earnings materialization, infer liquidity or mix provider modes.

Advanced B08 refund/provider reconciliation, late-payment refund and external
recovery workflow controls remain backend operational tools; M13 exposes B09
source recovery ceilings and original-reference payout reconciliation only.

## M14: B10 content and B11 company support/marketing

Verified local backend support router/service/validation, marketing service,
merchandising router/service/validation, B11.md/request index and B10 contracts.
No live API, seed, worker, support message, campaign or suppression was executed.
All protected operations use current verified Bearer accounts; B11 shared limit
is 100/15 minutes, support sends additionally 30/15 minutes. Guest/order credentials
are not company-support authority. Backend role and assignee checks remain decisive.

Support/admin GET /support/threads?after returns the shared queue, ascending UUIDs,
max 50; owners' existing reads retain strict ownership. GET /:id returns
id/ownerId/assignedTo/subject/status/version. PATCH /:id takes status open/closed,
expectedVersion and optional assignedTo UUID/null; assignee must be a verified
support/administrator. Assignment is routing metadata, not exclusive access.
GET /:id/messages?after=0&limit=50 uses exact ascending uint64 decimal-string IDs;
nextCursor is only pagination, not a claim that another participant read a message.
POST messages uses clientId UUID/body plain text <=2,000. Same author/thread/key
replay is exact, including after close; changed content conflicts. Staff cannot
create owner threads. No attachments, customer directory, SLA/unread metadata or
support-audit read endpoint exists. HTTP refresh/history is supported; no socket,
push delivery or read-receipt claim is introduced.

Administrator GET /admin/banners?after&limit=20 and /admin/reviews?after&limit=20
return ascending UUID pages (server max 50). Review projection includes ID,
productId, rating/body/status/version, not customer identity. PATCH review takes
decision approved/rejected, expectedVersion and appropriate/spam/abuse/personal_data/
irrelevant reason; approval requires appropriate, rejection forbids it. Rating
positivity is not an eligibility gate for moderation. POST /admin/banners and PUT
/:id (full replacement plus expectedVersion) use title <=150/body <=500 plain text,
existing product imageId, targetType product/category, targetId, draft/published/
archived, nullable whole-second UTC startsAt/endsAt with ordered bounds. Creation
is non-idempotent. No deletion or dedicated banner image upload exists. Public
GET /banners pages only server-eligible published content, schedules and targets;
storefront promotions use that projection and existing public product-image bytes.
The browser never reconstructs visibility from the administrator list.

Administrator POST /admin/marketing/campaigns uses clientId UUID, subject <=150
and body <=2,000 plain text; encrypted content is immutable and identical requester/
clientId/body replay returns current ID/status/version. No campaign list, content
read or edit endpoint exists. GET /:id returns safe metadata and grouped
status/count deliveryStates (SQL count may be a decimal string). POST /:id/dispatch
uses expectedVersion; first dispatch freezes <=500 verified, opted-in, unsuppressed
recipients and queues once. Replays of a dispatched campaign return ID/status
without version/recipients; new dispatch may return recipient count. Readback
confirms dispatched version; no recipient export or audience preview is inferred.
AUDIENCE_TOO_LARGE is 422; stale versions/conflicting keys are 409. Pending,
fake_accepted and transport acceptance are distinct from recipient delivery/read.
No live marketing adapter or worker execution is authorized by this implementation.

POST /admin/marketing/suppressions takes a known userId with existing preference,
returns suppressed:true, increments backend preference version/audit. There is no
other-user preference read or unsuppression endpoint; unknown outcomes stay locked
without a blind refresh/repeat control. GET /admin/notifications/email-jobs/:id is
administrator-only safe id/status/attempts/lastError/attemptsHistory. No recipient,
payload, token, listing, resend or transport action is exposed. Unknown error text
is hidden by the UI; no HTML is rendered. All feature DTO schemas strip extra fields.

No general marketplace audit feed/search/export or staff directory/invitation/role
edit/revocation route exists. The Audit history page links to existing seller,
order and payout projections with explicit limitations. Backend support/marketing/
merchandising audit persistence does not imply a public read contract. Staff & roles
explains provisioning dependency; no invented requests or fictitious events appear.

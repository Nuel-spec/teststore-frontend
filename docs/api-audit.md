# API audit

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

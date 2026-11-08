# API audit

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

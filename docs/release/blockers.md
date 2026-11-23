# Release blockers and accepted capability limits

| Gate                                     | Current evidence                                                | Required before claiming readiness                                                              |
| ---------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Staging integration                      | Unavailable; user authorized local read-only checks only        | Approved staging host/test data and authenticated end-to-end evidence                           |
| Real payments/refunds/transfers/webhooks | Synthetic frontend scenarios only                               | Separate sandbox/provider approval and signed public webhook reconciliation evidence            |
| Transactional email and marketing        | Synthetic metadata/queue states; no worker/send run             | Real approved transport, recipient receipt evidence and marketing policy/unsubscribe acceptance |
| Hosting/TLS/DNS/proxy/headers/CSP        | Reviewable same-origin templates, not installed or nginx-tested | Operator decisions, nginx -t and actual staging HTTPS/deep-link/cache/header/log checks         |
| Database/restore/capacity/monitoring     | Local readiness only; existing backend runbooks are references  | Chosen-host backup/restore, capacity, alerts, supervision and named owners                      |
| Accessibility/device acceptance          | Automated axe plus keyboard/responsive browser cases            | Review automated incomplete checks; assistive technology, real mobile and chosen OS acceptance  |
| Screenshot source gap                    | 89 supplied PNGs map to routes; prompt requests 90              | Supply/identify missing reference or explicitly revise the requested count; no fabricated row   |
| Branch protection/release approval       | Draft PR/CI workflow only                                       | Owner verifies required review/check rules, no force-push main and explicit deployment approval |

Backend capability limits accepted in prior milestones remain visible: no general
audit feed/export, staff administration, campaign directory/content read, inactive
category directory, product deletion, global order/delivery discovery, customer
order directory or return-line/evidence reads. Identity collection/provider
verification and rejected-seller reapplication remain unsupported. These are not
simulated by the frontend. Decide pilot scope explicitly; frontend tests cannot
remove missing backend contracts. No hidden identity form or prototype area switcher
is added for screenshot resemblance.

Additional frontend capability gaps: B10 customer review create/edit/public-list
and B11 own marketing preference/public unsubscribe APIs exist, but customer-facing
flows are not implemented here. Admin review moderation and campaign dispatch do
not establish these capabilities. Live marketing must remain disabled until the
customer consent/unsubscribe UI, URL/headers, sender policy and real transport are
implemented and independently accepted. These gaps are not misreported as missing
backend endpoints. See route-api-matrix.md.

Governance inspection: GitHub main-protection/ruleset APIs returned HTTP 403 to the
available credential. `github-governance.json` records this read-only result. The
required review count, required checks and force-push prevention cannot be verified
or changed with this credential; the repository owner must verify/establish them.
No repository policy, permissions or credentials were modified.

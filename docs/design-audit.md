# Design audit

Reviewed all 89 PNGs using area contact sheets: 29 storefront, 18 seller, and 42
admin. Actual location is `teststore/`, not `design-references/`. Originals remain
unchanged. This is a pattern audit, not a pixel measurement. All filenames appear
in `design-inventory.md`.

| Area       | Observed screens                                                                                                                                             | Layout patterns                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Storefront | Landing, product grid/details, basket, checkout contact/delivery/payment, payment pending/success/delay, tracking, returns, account forms, mobile view, chat | Announcement strip, brand/search/account header, categories, centered content, dark footer; reduced checkout header; split account forms |
| Seller     | Overview, products/editor, stock, orders/details/status, earnings/payouts, settings/security, business/contact/payment/identity onboarding                   | Dark sidebar and utility header, pale canvas, white content cards; split onboarding                                                      |
| Admin      | Overview, catalogue, sellers/approval, orders, returns, delivery, finance, marketing, reports, audit, support, staff roles, settings/onboarding              | Shared workspace geometry, more management navigation, detail panels, centered dialogs over dimmed content                               |

Common patterns: forest-green navigation, medium-green actions, mint selection and
success fills, pale gray-green canvas, white bordered cards, fine dividers, modest
rounding, muted metadata, compact table rows, status pills, and generous spacing.
Screens show naira amounts; locale and money representation still need contracts.

Shared candidates: buttons, fields, cards, badges, page headings, tabs, search/filter
toolbars, tables, pagination, metrics, product tiles/galleries, order summaries,
steppers, dialogs, upload controls, empty/error states, and conversation panels.
Only primitives and shell composition belong to M00.

Some admin filenames depict seller onboarding/settings; directory placement does
not establish role permissions. Mobile storefront examples use stacked content.
Dashboard mobile behavior is unspecified; M00 wraps navigation at narrow widths.
Dependencies: exact tokens/fonts/logos/icons, interaction states, dashboard mobile
specifications, and approved role/navigation mapping.

# TestStore engineering standards

## Scope

Implement only the active milestone. M00–M11 were merged and approved. M12 covers
administrator order lookup/details, unpaid cancellation/failure, company fulfilment,
and returns creation/review/inspection using verified B06/B08 contracts. There is
no global order/delivery list or return-lines detail endpoint: use known order IDs
and clearly bounded returns pages. Paid parent order status stays paid; delivery
and pickup progress are separate. Confirm sensitive operations; never blindly
replay a non-idempotent write. Provider refund reconciliation, late refunds,
finance recoveries, catalogue/finance/reports remain outside M12. Identity
verification and rejected-seller reapplication remain unsupported. General
support/staff/audit tools belong to M14. Never begin M13 without explicit
acceptance and authorization. Never merge a PR automatically.

## Architecture and development

- Use React, strict TypeScript, and Vite. Avoid `any`, unsafe casts, circular imports, and speculative abstractions.
- Dependencies flow `app → areas → features → shared`. Shared code cannot import higher layers; ESLint enforces this boundary.
- App owns providers/store/router; areas own shells; features own business capabilities with small public exports; shared owns domain-independent primitives and infrastructure.
- One RTK Query API owns server state. Inject verified endpoints from features. Never duplicate remote data in Redux slices. Use typed Redux hooks.
- Use React state locally, URL state for navigation, React Hook Form with Zod for forms, and Redux slices only for shared client state.
- Read public environment values centrally through `shared/config/env.ts`. Never store secrets in browser config, bundles, fixtures, logs, or commits.
- Confirm methods, paths, bodies, errors, pagination, and authorization before defining API contracts. Request a Postman export if documentation is unreadable. Never invent endpoints or execute collections blindly.
- Preserve supplied resources in `teststore/` and `api/`. Do not commit raw API examples containing account or authentication data.
- Use shared CSS tokens and semantic primitives; support narrow screens, keyboard navigation, visible focus, labels, and understandable errors. Screenshot-derived tokens are provisional.
- Do not add the prototype top bar with TestStore, Storefront, Seller dashboard, Admin dashboard, and Lagos location. Keep this area switcher off every current and future page; use each area's own navigation.

## Testing

Run `npm run check` and `npm run test:e2e` before completion. Test observable
behavior and meaningful integration/error cases. Use isolated stores and routers.
Never call production APIs from tests. Add sanitized mocks when implementing APIs.
Record blocked checks honestly; do not claim unrun checks passed.

## Milestone completion

1. Inspect repository status and preserve unrelated changes.
2. Create `feat/mNN-description` from approved main; use `fix/mNN-description` for corrections.
3. Present the plan before major changes and record architecture decisions.
4. Complete scope, run quality checks, and fix failures.
5. Update `docs/milestones/MNN.md` with actual results and outstanding dependencies.
6. Review the staged diff, stage intended files only, and commit with milestone prefix.
7. Push and open a draft PR if credentials permit. Use the PR workflow or GitHub CLI. Never print credentials.
8. Report commit, PR URL, or precise blockers; stop for human review.

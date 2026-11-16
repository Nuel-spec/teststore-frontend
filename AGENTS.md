# TestStore engineering standards

## Scope

Implement only the active milestone. M00-M14 were merged and approved. M15 covers
full-system integration, accessibility, performance, cross-browser/role/privacy
verification, screenshot/route/API audit and release preparation. Staging is
unavailable: user authorizes local read-only backend checks only. Never run seeds,
workers, collections, live mutations, provider effects or deploy. Keep missing
backend contracts and production/provider/hosting acceptance explicit; mocked
critical paths do not establish production readiness. Identity collection remains
blocked. Open a draft release PR and stop for human review; never merge automatically.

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

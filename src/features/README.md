# Feature modules

Create business modules only in an approved milestone. A module may contain
`api/`, `components/`, `hooks/`, `schemas/`, and `model/`, with a small public
`index.ts`. Inject verified endpoints into `shared/api/base-api.ts` using
`baseApi.injectEndpoints`. Keep server state in RTK Query, form state in React
Hook Form with Zod, navigation state in the URL, and local UI state in React.
Use Redux slices only for client state shared across unrelated routes.

Dependencies flow from app → areas → features → shared. Shared code cannot
import higher layers. Avoid deep imports across feature boundaries and circular
dependencies. Do not create empty domain slices or speculative API types.

# Release-readiness audit

**Recommendation — conditionally ready for a low-volume educational deployment.**
Local release blockers are resolved. Before opening public traffic, the
developer must accept the PR and confirm the Render build, Atlas connectivity
and permissions, administrator login, and the practical quota behavior of
clients behind Render's proxy. This audit used fetched main revision
`4ec5ff21721af944e1de182ce9b0b339a9be3d7d` as its base and exercised the release
candidate locally. It did not provision, deploy, merge, or access an external
application database.

## Findings

| Priority | Status | Finding and practical effect |
| --- | --- | --- |
| P0 | None identified | The reviewed application paths showed no critical release blocker at this priority. |
| P1 | Resolved | The production script required a physical dotenv file. Start now reads process variables, uses the injected port and binds to `0.0.0.0`. Development still loads the local dotenv file. [Scripts](../package.json) · [Startup](../src/index.ts) |
| P1 | Resolved | The entry point previously had no signal-driven drain. It now stops accepting connections, waits for active HTTP requests, closes MongoDB, and fails after a bounded 25-second shutdown window. A duplicate signal during graceful shutdown does not interrupt the drain. [Startup and shutdown](../src/index.ts) |
| P2 | Resolved | Transaction topology alone allowed an old replica set to reach HTTP startup even though Comments needs snapshot aggregation and the concise lookup syntax from MongoDB 5.0. Startup checks the minimum wire version and still waits for every required index before listening. [Database compatibility check](../src/shared/db/dbConnection.ts) · [Startup](../src/index.ts) |
| P2 | Open deployment check | Auth quotas are local to each process and keyed by the direct peer. Many Render clients may share a quota. Blindly accepting forwarded IP headers would let clients influence rate-limit identity unless the proxy contract is verified. Keep Express's untrusted-proxy default for the educational release and confirm quota behavior at the edge before expanding traffic. [Limiter](../src/middlewares/rate-limit.middleware.ts) · [App setup](../src/app.ts) |
| P2 | Open product policy | Password changes do not revoke existing JWTs during their remaining 15-minute lifetime. The first-admin command does not act as a recovery tool if the only administrator is later deactivated or demoted. Restrict signing-key access and have the developer approve an admin recovery policy before relying on the service for important data. [JWT](../src/shared/security/token.ts) · [User service](../src/modules/users/user.service.ts) · [Bootstrap persistence](../src/modules/users/user.repository.ts) |
| P2 | Open capacity and operational check | Atlas Free ignores disk spill for aggregation. Literal substring searches, large offsets, and snapshot lookups can become costly even with bounded pages. The liveness endpoint also stays HTTP-only after startup. Confirm index permissions and network reachability, and monitor database failures and growth separately from `/health`. [Comment listing](../src/modules/comments/comment.repository.ts) · [Health handler](../src/routes/health.route.ts) · [Atlas Free limits](https://github.com/mongodb/docs/blob/main/content/atlas/source/reference/free-shared-limitations.txt) |
| P3 | Open hardening | Authentication loads the full User entity including a non-serialized hash. Error logs largely report a type and stage, which limits production diagnosis while avoiding request bodies, tokens, and raw driver errors. Login short-circuits for an unknown username and registration explicitly reports existing identifiers. Consider credential-minimal projections, correlation IDs, and a documented identifier disclosure policy as follow-up. [Authentication](../src/middlewares/authentication.middleware.ts) · [User persistence](../src/modules/users/user.repository.ts) · [Errors](../src/middlewares/error.middleware.ts) |

## Architecture and security review

- The app composition root assembles shared security adapters and all four modules. HTTP validation and middleware precede service orchestration, with repository adapters responsible for MongoDB writes. No change to domain contracts was required. [Composition root](../src/composition.ts) · [App setup](../src/app.ts)
- JWT verification allowlists HS256, checks expiry and subject, then loads the current role and activity from MongoDB. Authenticated mutations combine route permissions with service and persistence ownership checks. Passwords are hashed with Argon2id, and User response projections omit the hash. Use a distinct random signing key per deployment. [JWT](../src/shared/security/token.ts) · [Authentication](../src/middlewares/authentication.middleware.ts) · [Password hashing](../src/shared/security/password.ts) · [Permissions](../src/shared/config/permissions.ts)
- Strict Zod shapes protect body and query contracts. IDs are checked before resource access, author IDs come from authentication, and repositories apply field-specific mutations. The centralized handler maps validation, authorization, duplicate, malformed-body, oversized-body and unsupported-encoding errors. Helmet, CORS allowlisting and the 100 KB JSON parser limit are active. [ID validation](../src/middlewares/validation.middleware.ts) · [Error handler](../src/middlewares/error.middleware.ts) · [App setup](../src/app.ts)
- Shared document writes coordinate category deletion against blog creation or reassignment, and blog deletion or publication changes against comment mutations. The driver retries transient transaction errors. Blog visibility is evaluated in the query and Comment list totals are computed from the snapshot-filtered input. Direct maintenance writes and mixed-version deployments must preserve the same invariants. [Categories persistence](../src/modules/categories/category.repository.ts) · [Blogs persistence](../src/modules/blogs/blog.repository.ts) · [Comments persistence](../src/modules/comments/comment.repository.ts)
- The committed dotenv template contains a credential-free local URI and an empty signing key. Tracked and pending project files were scanned for private keys, provider tokens, credential-bearing URIs, literal JWTs and static signing keys without printing values. No matching material was detected. The lockfile retains existing package versions. The JWT typings and development-mode log formatter are classified as dev dependencies. [Environment template](../.env.example) · [Ignore rules](../.gitignore) · [Manifest](../package.json)

## Functional coverage

“Verified” below means that the compiled release candidate was exercised against the isolated database. The automated test suite also covers the router/OpenAPI contract and important failure and concurrency paths.

| Area | Functional operations | Release status |
| --- | --- | --- |
| System | `GET /health` | Implemented and verified. HTTP liveness only. |
| Users | `POST /users/register`, `POST /users/login`, `GET /users`, `POST /users`, `GET /users/:id`, `PATCH /users/:id`, `PATCH /users/:id/password`, `PATCH /users/:id/role`, `PATCH /users/:id/activity` | All 9 implemented and verified. Smoke covered admin bootstrap, new and old password behavior, administrative creation, role and activity, profile ownership and forbidden access. |
| Categories | `GET /categories`, `POST /categories`, `GET /categories/:id`, `PATCH /categories/:id`, `DELETE /categories/:id` | All 5 implemented and verified, including referenced-category conflict. |
| Blogs | `GET /blogs`, `POST /blogs`, `GET /blogs/:id`, `PATCH /blogs/:id`, `DELETE /blogs/:id` | All 5 implemented and verified, including draft visibility, publication, ownership and referenced-blog conflict. |
| Comments | `GET /comments`, `POST /comments`, `GET /comments/:id`, `PATCH /comments/:id`, `DELETE /comments/:id` | All 5 implemented and verified. Regression coverage includes visibility-aware totals and publication/deletion races. |
| Documentation | `/documents/openapi.json` and `/documents/swagger/` | Implemented and verified, separate from the 25 functional operations. The spec validates and matches the actual Express routers. Swagger rendered the 25 operations in Chromium with the normal Helmet policy. |
| Likes and visitors | ERD fields and response defaults | Counts are implemented and covered by Blogs regression tests. Tracking, mutations and engagement endpoints are intentionally deferred. |
| Account lifecycle | User deletion, cascading data policy, refresh tokens, and revocation | Intentionally deferred. The ERD's tokens table has no implemented refresh-token equivalent. |
| Production topology | Target Render and Atlas deployment, sharded failover, forced-shutdown watchdog path | Implemented release configuration and timeout; provider deployment, failover and forced termination after the deadline were not independently exercised. Local shutdown was verified. |
| Assignment scope | Original full assignment and rules beyond the repository ERD, README and supplied task requirements | Unclear. No claim is made about requirements that were not available. |

## Verification results

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile --prod=false` | Passed in a clean checkout copy with Node.js 24.22.3, Corepack and pnpm 12.25.1 under `NODE_ENV=production`. The TypeScript compiler was installed. |
| `pnpm typecheck` and `pnpm build` | Passed. The build used the pinned pnpm version and development dependencies. |
| `pnpm test` | 11 passed. |
| `pnpm test:integration` | 32 passed on an isolated disposable MongoDB 8.0 replica set. Includes bootstrap concurrency and conflicts, startup failures, unique indexes, ownership, publication visibility and inter-module write races. |
| Production-only `pnpm install --frozen-lockfile --prod` and smoke | Passed in a separate runtime directory with no dotenv file or compiler. Started via `node dist/index.js` with process environment variables. Exercised all 25 functional operations, invalid bootstrap input, first-admin creation and idempotent retry, both reference conflicts, OpenAPI JSON and actual Swagger rendering in Chromium. SIGTERM drained an active HTTP request. Repeated signals and a separate SIGINT run exited cleanly. |
| `pnpm audit` and `pnpm audit --prod` | Both reported zero known advisories. This covers the registry advisory results for the locked packages, rather than a review of the OS or future advisories. |
| `git diff --check` | Passed. |

## Provider compatibility and evidence

Use the exact manual configuration and the local bootstrap procedure in the
[README](../README.md). Node.js 24.22.3 is a published Node.js 24 LTS release and
ran the pinned pnpm version successfully. The checked Render Web Service
schema defines the native Node runtime, build/start commands, health check path
and SIGTERM-to-SIGKILL grace setting. Render's Express example defines Free,
passes `PORT` to the process and uses a direct Node start command. The primary
`render.com/docs` site returned HTTP 403 from this environment, so direct
confirmation of the current dashboard, plan limits and Node picker was
unavailable. The first-party Render references below were accessible. Confirm
these plan details in the dashboard before deploying.
[Node.js distribution index](https://nodejs.org/dist/index.json) ·
[Render Web Service resource reference](https://github.com/render-oss/terraform-provider-render/blob/main/docs/resources/web_service.md) ·
[Render Express example](https://github.com/render-examples/express-hello-world) ·
[Render Free documentation](https://render.com/docs/free)

For Atlas, the official Free limits state MongoDB 8.0 with a three-node
replica set, 500 connections, no aggregation disk spill and possible auto-pause
after 30 inactive days with no connections. MongoDB documents snapshot
aggregation outside transactions and snapshot reads inside transactions. The
application uses the same MongoDB major version locally. Actual Atlas
connectivity, permissions, service limits under load, and Render egress were
not tested. Allowlist the intended addresses, check the named database and
index permissions, and use the developer-operated bootstrap procedure.
[Atlas Free limits](https://github.com/mongodb/docs/blob/main/content/atlas/source/reference/free-shared-limitations.txt) ·
[MongoDB snapshot read concern](https://github.com/mongodb/docs/blob/master/source/reference/read-concern-snapshot.txt)

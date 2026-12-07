# Blog API

A RESTful Blog API built with TypeScript, Express.js and MongoDB as part of a backend development capstone project.

The project focuses not only on implementing a functional REST API but also on exploring backend architecture, domain modeling, dependency management, application security, and AI-assisted software engineering.

**Project status:** Release candidate for human review. Render deployment is pending.

## 🎯 Educational Objectives

The primary objective of this project is to gain practical experience with architectural and engineering concepts beyond basic CRUD operations.

- Object-Oriented Programming (OOP)
- Domain modeling and encapsulation
- Separation of concerns
- Dependency Injection (DI)
- Dependency Inversion Principle (DIP)
- Repository Pattern
- Composition Root
- Modular application architecture
- Authentication and Authorization
- Role-Based Access Control (RBAC)
- Resource Ownership
- Centralized error handling
- Manual and automated API testing
- AI-assisted software development

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Runtime environment |
| TypeScript | Static typing |
| Express.js 5 | HTTP framework |
| MongoDB | Database |
| Mongoose | Object Data Modeling |
| Zod | Input validation |
| Argon2id | Password hashing |
| JSON Web Token | Authentication |
| Pino | Application logging |
| Helmet | HTTP security headers |
| CORS | Cross-origin resource sharing |
| pnpm | Package management |
| tsx | Development environment |

## 🏗️ Architecture

The project follows a domain-oriented modular monolith architecture with explicit dependency injection and a layered structure within each functional module.

The implementation incorporates selected principles and patterns from Clean Architecture and Domain-Driven Design (DDD), without attempting to implement either methodology in its entirety.

### Architectural Trade-offs

For an application of this size, a conventional layered CRUD architecture would generally be a simpler and more cost-effective solution.

The additional abstraction introduced in this project increases implementation complexity and development time.

However, this complexity is intentional and serves an educational purpose.

The project provides an opportunity to explore architectural boundaries, dependency inversion, domain behavior, infrastructure isolation, and testability in preparation for more complex backend systems.

The architecture should therefore be evaluated in the context of its learning objectives rather than as a universal recommendation for small REST APIs.

### Architectural Components

| Component | Responsibility |
|---|---|
| Entity | Domain state, behavior and invariants |
| Model | Database schema and persistence representation |
| Repository | Data access and persistence abstraction |
| Service | Application operations and business orchestration |
| Validation | Runtime input validation |
| Controller | HTTP request and response handling |
| Router | Endpoint definition and middleware orchestration |
| Middleware | Authentication, authorization and cross-cutting concerns |
| Module Composition | Construction of module-specific dependencies |
| Composition Root | Application-wide dependency assembly |

### Request Lifecycle

HTTP Request → Global Middleware → Router → Route-Specific Middleware → Controller → Service → Entity / Repository → Database

The exact execution path depends on the requested operation.

### Dependency Management

Dependencies are explicitly injected rather than instantiated directly inside business components.

Each functional module has its own composition function, responsible for assembling its internal components.

The application-level Composition Root manages shared dependencies and connects individual modules.

This approach reduces coupling and supports isolated testing and replacement of infrastructure implementations.

## 📂 Project Structure

```text
src/
├── middlewares/
│   ├── authentication.middleware.ts
│   ├── authorization.middleware.ts
│   ├── validation.middleware.ts
│   ├── not-found.middleware.ts
│   └── error.middleware.ts
├── modules/
│   └── users/
│       ├── user.entity.ts
│       ├── user.model.ts
│       ├── user.repository.ts
│       ├── user.service.ts
│       ├── user.validation.ts
│       ├── user.controller.ts
│       ├── user.route.ts
│       └── user.composition.ts
├── routes/
│   └── health.route.ts
├── shared/
│   ├── config/
│   ├── db/
│   ├── error/
│   ├── logger/
│   └── security/
├── composition.ts
├── app.ts
└── index.ts
```

## 🔐 Security

The application currently implements several security mechanisms:

- Argon2id password hashing
- JWT access tokens with a limited lifetime
- Role-Based Access Control
- Resource ownership verification
- Account activity verification
- Strict input validation
- Protection against unauthorized role modification
- Explicit response field selection
- HTTP security headers
- CORS configuration
- Request body size limitation
- Centralized error handling

Authentication verifies both the JWT and the current account state in the database.

User roles are retrieved from the database rather than trusted solely from token claims.

Sensitive information, including password hashes, is excluded from API responses.

These mechanisms represent a foundational security layer, not a comprehensive production security solution.

## 📡 API Endpoints

- **Swagger UI** `/documents/swagger/`
- **OpenAPI 3.0.3 JSON** `/documents/openapi.json`

The specification covers all 25 functional endpoints listed below. Both
documentation URLs use the running API's origin and are available without
authentication. The Swagger UI assets ship with the production dependencies.
The TypeScript build compiles the specification into `dist`; no separate asset
copy or CDN access is required.

To try protected endpoints, open **POST /users/login**, select **Try it out**,
and execute it with your account credentials. Copy `data.accessToken`, select
**Authorize**, and paste the token without the `Bearer` prefix. Subsequent
protected requests use that token until you log out of the Swagger UI, reload
the page, or the token expires after 15 minutes. The UI keeps authorization in
memory and does not send the specification to an external validator.

### System

| Method | Endpoint | Access |
|---|---|---|
| GET | `/health` | Public |

### Users

| Method | Endpoint | Access |
|---|---|---|
| POST | `/users/register` | Public |
| POST | `/users/login` | Public |
| GET | `/users` | Admin |
| GET | `/users/:id` | Owner / Admin |
| POST | `/users` | Admin |
| PATCH | `/users/:id` | Owner / Admin |
| PATCH | `/users/:id/password` | Owner |
| PATCH | `/users/:id/role` | Admin |
| PATCH | `/users/:id/activity` | Admin |

### Categories

| Method | Endpoint | Access | Success |
| ------ | -------- | ------ | ------- |
| GET | `/categories` | User / Admin | `200` with pagination |
| GET | `/categories/:id` | User / Admin | `200` |
| POST | `/categories` | Admin | `201` |
| PATCH | `/categories/:id` | Admin | `200` |
| DELETE | `/categories/:id` | Admin | `204` |

POST and PATCH accept `{ "name": "Technology" }`. Names are trimmed, normalized
to Unicode NFC, and limited to 1–100 characters. Responses preserve display
case. A case-insensitive unique index enforces name uniqueness and conflicts
return `409`. Categories expose `id`, `name`, `createdAt`, and `updatedAt`.

The list accepts `page` (default `1`), `limit` (default `20`, maximum `100`),
`search` (case-insensitive literal substring), `sortBy` (`name`, `createdAt`, or
`updatedAt`, default `createdAt`), and `order` (`asc` or `desc`, default `asc`).
It returns `{ success, data, pagination: { page, limit, total, totalPages } }`.

Deleting a category referenced by any blog, including a draft, returns `409`.

### Blogs

| Method | Endpoint | Access | Success |
| ------ | -------- | ------ | ------- |
| GET | `/blogs` | Authenticated User / Admin | `200` with pagination |
| GET | `/blogs/:id` | Authenticated User / Admin | `200` |
| POST | `/blogs` | Authenticated User / Admin | `201` |
| PATCH | `/blogs/:id` | Author / Admin | `200` |
| DELETE | `/blogs/:id` | Author / Admin | `204` |

Users see published blogs and their own drafts. Admins see every blog. The
same visibility filter applies to individual reads, list items and list totals.
An inaccessible draft returns `404`. Attempts to edit or delete another
author's published blog return `403`. The API assigns `userId` from the
authenticated account, including when an Admin creates a blog.

Create requires `title` (1–200 characters), `content` (1–10,000 characters),
and `categoryId` (a 24-character ObjectId string). Optional `isPublish`
defaults to `false`. Optional `image` is an HTTP(S) URL of up to 2,048 characters
without user credentials. PATCH accepts these same fields and requires at least
one. Set `image` to `null` in PATCH to remove it. String length limits apply
after trimming. An unknown category returns `404`.

Responses use string ObjectIds and include `createdAt` and `updatedAt`.
`likes` and `countOfVisitors` start at `0` and are server-managed. The ERD's SQL
`serial` on `likes` is represented as a numeric count in MongoDB. Publication
uses the ERD's `isPublish` field name.

The list accepts `categoryId`, `isPublish` (`true` or `false`), a literal
case-insensitive substring `search` across title and content (1–100 characters),
`page` (1–10,000, default `1`), `limit` (1–100, default `20`), `sortBy` (`title`,
`createdAt` or `updatedAt`, default `createdAt`), and `order` (`asc` or `desc`,
default `asc`). Results use the Users pagination envelope and an ID tie-breaker.

#### Referential integrity and database topology

The API requires a transaction-capable MongoDB replica set or sharded cluster.
Startup rejects standalone MongoDB. Creating a blog, changing its category,
and deleting a category each write a private guard field on the target Category
inside a transaction. Category deletion checks the Blogs category index in the
same transaction. This shared write forces competing transactions to conflict
and retry with a new snapshot across application instances. A Blog write that
wins makes deletion return `409`. A deletion that wins makes the Blog write
return `404`. The driver retries transient transaction errors and uncertain
commits. The guard does not change timestamps or appear in category responses.
This guarantee applies to writes through the application; direct maintenance
writes must preserve the same invariant.

### Comments

| Method | Endpoint | Access | Success |
| ------ | -------- | ------ | ------- |
| GET | `/comments` | Authenticated User / Admin | `200` with pagination |
| GET | `/comments/:id` | Authenticated User / Admin | `200` |
| POST | `/comments` | Authenticated User / Admin | `201` |
| PATCH | `/comments/:id` | Comment author / Admin | `200` |
| DELETE | `/comments/:id` | Comment author / Admin | `204` |

Users can read and comment on published blogs and their own drafts. Users can
edit or delete their own comments while they can still see the parent blog.
Admins can read and moderate comments on every blog, including drafts. An
inaccessible comment or parent is treated as missing (`404`). Editing or
deleting another author's comment on an accessible blog returns `403`.

POST accepts `blogId` (a 24-character ObjectId string) and `comment`.
PATCH accepts only `comment`. The text is trimmed, normalized to Unicode NFC,
and limited to 1–2,000 characters after normalization. The API takes `userId`
from the authenticated account. Responses include `id`, `userId`, `blogId`,
`comment`, `createdAt`, and `updatedAt`. IDs are strings in HTTP responses.

The list accepts `blogId`, literal case-insensitive substring `search`
(1–100 characters), `page` (1–10,000, default `1`), `limit` (1–100, default `20`),
`sortBy` (`createdAt` or `updatedAt`, default `createdAt`), and `order` (`asc`
or `desc`, default `asc`). It uses the Users pagination envelope and an ID
tie-breaker. A snapshot aggregation applies the Blogs visibility rule before
pagination and counting, so a hidden parent produces an empty filtered list.

#### Comment integrity and concurrent publication changes

Creating, editing, and deleting a comment writes a private guard field on its
parent Blog and applies the comment mutation in the same transaction. The
guard checks Blog visibility in its write predicate, and edits and deletions
also match the comment's immutable parent and the acting author's ID for
regular users. Only the comment text is updated. The guard leaves the Blog's
timestamps and response fields unchanged.

Publication updates write the same Blog document and use majority write concern.
If an unpublish wins, the driver retries any conflicting transaction and the
visibility check rejects a now-inaccessible comment write. If the comment write
wins, it commits under the earlier visibility state and becomes hidden from
non-owners of the Blog when the Blog is unpublished. The Blog author and
Admins retain visibility.

Blog deletion uses the same guard, keeps the ownership predicate, and checks
the Comments reference index in that transaction. It returns `409` while any
comment references the blog. If deletion wins a race against creation, the
create returns `404`. The driver retries transient transaction errors and
uncertain commits. All instances serving Blog deletions must use the guarded
path before Comments writes are enabled. Direct maintenance writes must
preserve these invariants. User deletion remains disabled pending a separate
cross-module integrity policy.

## 🧪 Testing

Manual integration testing is performed using the REST Client extension for Visual Studio Code.

The implemented scenarios verify the complete request lifecycle, including middleware execution, business logic and database interaction.

### Successfully Verified Scenarios

- [x] Health check
- [x] User registration
- [x] Duplicate registration rejection
- [x] User authentication
- [x] Authenticated profile retrieval
- [x] Missing JWT rejection
- [x] Invalid JWT rejection
- [x] Administrative access restriction
- [x] Rejection of access to an unrelated user ID
- [x] Privilege escalation prevention
- [x] Mass assignment rejection
- [x] Profile update and persistence
- [x] Incorrect current password rejection
- [x] Password modification
- [x] Repeated password modification using the old password
- [x] Login rejection with the old password
- [x] Successful login with the new password

The release smoke test covers the administrative workflows and all 25 functional
operations against a disposable MongoDB replica set. See the [release audit](docs/release-audit.md)
for verified coverage and limits.

`pnpm test` runs regression tests without MongoDB. For the MongoDB
regression suite, set `USERS_TEST_MONGO_URI` to a disposable local MongoDB
replica set with a writable primary, such as a single-node replica set at
`mongodb://127.0.0.1:27017`, and run `pnpm test:integration`. Each suite uses a
randomly named database and drops it when finished. With Docker, publish the
same port that the replica set advertises to the local driver.

## 🤖 AI-Assisted Development

This project also serves as a practical exploration of human–AI collaboration in software engineering.

The development process is divided into two stages.

### Stage 1 — Guided Development

The Users module was implemented through a collaborative learning process involving the developer and ChatGPT.

ChatGPT was used as a technical mentor and engineering assistant for:

- Architecture discussions
- Explanation of unfamiliar concepts
- Implementation examples
- Code review
- Debugging assistance
- Security considerations
- Manual test scenario preparation

The developer participated directly in architectural decisions, implementation, debugging and manual verification.

The objective of this stage was to establish an understandable architectural foundation before delegating implementation tasks to an AI coding agent.

### Stage 2 — AI Agent-Assisted Implementation

The developer defined requirements, module boundaries, business rules and acceptance criteria. The jointly developed Users module served as the architectural reference.

OpenAI Codex contributed Users stabilization, the Categories, Blogs and Comments modules, OpenAPI documentation, automated tests and release preparation.

Tasks 02 through 06 are in `main`. Release readiness is prepared for human review and acceptance. Automated verification supports that decision. Deployment remains a separate developer action.

The educational objective of this stage is to develop practical skills in:

- Technical specification writing
- AI coding agent task delegation
- Architectural consistency
- Generated code review
- Test-driven verification
- Quality control of AI-assisted implementations

AI-generated code is treated as an implementation contribution rather than an automatically accepted solution.

## 🚀 Getting Started

### Requirements

- Node.js 24 LTS. The pinned and verified release runtime is `24.22.3`.
- pnpm `12.25.1` via the `packageManager` pin. Node.js 24 includes Corepack.
- MongoDB 5.0+ replica set, or a sharded cluster supporting transactions and
  snapshot `$lookup` for the deployed collection topology. Integration tests
  run on MongoDB 8.0. Standalone MongoDB is rejected at startup.

### Install and run locally

```bash
corepack enable
pnpm install --frozen-lockfile
cp .env.example .env
```

Fill in `JWT_SECRET` and point `MONGODB_URI` to your local replica set, then run
`pnpm dev`. For a compiled local run, use `pnpm build` followed by
`node --env-file=.env dist/index.js`. `pnpm start` reads the process environment
and can run without a dotenv file.

Generate a distinct signing secret per deployment. For example, run
`node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`
in a private terminal and copy the output directly to the intended secret store.

| Setting | Purpose |
| --- | --- |
| `NODE_ENV` | `development` locally or `production` on Render |
| `PORT` | HTTP listener port, defaults to `8000`; Render supplies it |
| `MONGODB_URI` | Replica-set connection string including the application database name |
| `JWT_SECRET` | 64 hexadecimal characters generated from 32 random bytes |
| `CORS_ORIGINS` | Comma-separated canonical HTTP(S) origins without trailing slashes. Empty permits same-origin use only |

The process binds to `0.0.0.0` and creates the required indexes before opening the
HTTP listener. On `SIGTERM` or `SIGINT`, it closes the listener, drains active
requests and disconnects MongoDB, with a 25-second shutdown deadline.
`/health` checks HTTP liveness after startup. It does not probe MongoDB.

### First administrator

On Render Free, plan to bootstrap from your local machine because shell access
and one-off jobs are unavailable. First verify the Atlas project and database
name, allow only your local network address for this step, and use an Atlas
database user authorized for that database. Run `pnpm build` from the reviewed
checkout. Then run the following in a private Bash terminal. The prompts keep
credentials out of shell history, and the subshell limits their lifetime.

```bash
(
  set -e
  export NODE_ENV=production
  read -rsp 'Target Atlas URI including application database: ' MONGODB_URI; printf '\n'
  read -rp 'Administrator username: ' BOOTSTRAP_ADMIN_USERNAME
  read -rp 'Administrator email: ' BOOTSTRAP_ADMIN_EMAIL
  read -rp 'First name: ' BOOTSTRAP_ADMIN_FIRST_NAME
  read -rp 'Last name: ' BOOTSTRAP_ADMIN_LAST_NAME
  read -rsp 'Administrator password: ' BOOTSTRAP_ADMIN_PASSWORD; printf '\n'
  JWT_SECRET=$(node -p "require('node:crypto').randomBytes(32).toString('hex')")
  export MONGODB_URI JWT_SECRET BOOTSTRAP_ADMIN_USERNAME BOOTSTRAP_ADMIN_EMAIL
  export BOOTSTRAP_ADMIN_FIRST_NAME BOOTSTRAP_ADMIN_LAST_NAME BOOTSTRAP_ADMIN_PASSWORD
  pnpm admin:bootstrap
)
```

The CLI-only signing secret satisfies configuration validation. Keep the
deployment's real signing secret in Render. Bootstrap creates one active
administrator when the dedicated bootstrap account and any existing administrator
are absent. A rerun skips an existing administrator or bootstrap record, even
if the latter was demoted or deactivated. A conflicting ordinary account
causes the command to fail. Remove temporary local Atlas network access and
retain the administrator credentials only in your password manager.

### Render configuration

After human acceptance, create a **Web Service** manually. The following
configuration is for a low-volume educational deployment.

| Render field | Value |
| --- | --- |
| Git branch / root directory | `main` after acceptance / repository root (leave root directory blank) |
| Runtime / instance type | Node / Free |
| Build command | `corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm build` |
| Start command | `node dist/index.js` |
| Health check path | `/health` |
| Auto-Deploy | Off until the developer explicitly deploys the reviewed revision |
| Environment | `NODE_VERSION=24.22.3`, `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `CORS_ORIGINS` |

Set an empty `CORS_ORIGINS` for Swagger-only use, or enter the intended frontend
origins. Use Render's injected `PORT`. Keep bootstrap credentials out of the
service environment. The build explicitly installs development dependencies for
the TypeScript compiler and uses Corepack to honor the pnpm pin. Swagger UI and
its assets ship with the runtime dependencies.

Use an Atlas SRV connection string with the named application database and TLS.
Grant the service account only the database permissions it needs, including
index creation. Use Render's documented outbound addresses for the selected
region in the Atlas IP access list. If the Free service does not provide suitable
egress addresses, resolve network access before deployment. An Atlas Free
cluster is a MongoDB 8.0 replica set and has no aggregation disk spill. It limits
connections to 500 and can pause after 30 days without connections. Smoke-test
the intended cluster and monitor large paginated queries.

Express keeps its default untrusted-proxy setting. A reverse proxy can
therefore make clients share the per-process registration and login limits
(5/hour and 10/15 minutes respectively). Forwarded headers do not change the
limit key. Verify quota behavior on Render before broad public use. Free cold
starts and an idle Atlas cluster can add startup latency.

The [release audit](docs/release-audit.md) records the verified configuration,
remaining risks and provider sources. No Render deployment has been verified.

### Available Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start the development server |
| `pnpm build` | Compile TypeScript |
| `pnpm start` | Start the compiled application from process environment variables |
| `pnpm typecheck` | Verify TypeScript types |
| `pnpm test` | Run regression tests without MongoDB |
| `pnpm test:integration` | Run integration tests on a disposable MongoDB replica set |
| `pnpm admin:bootstrap` | Initialize the first administrator after building |

## 🗺️ Development Roadmap

### Foundation

- [x] Application infrastructure
- [x] MongoDB integration
- [x] Environment validation
- [x] Application logging
- [x] Modular architecture
- [x] Dependency injection
- [x] Centralized error handling

### Functional Modules

- [x] Users — core implementation
- [x] Categories — core implementation
- [x] Blogs — core implementation
- [x] Comments — core implementation

### Security and Reliability

- [x] JWT authentication
- [x] Role-Based Access Control
- [x] Resource ownership
- [x] Password hashing
- [x] Administrator initialization
- [x] Concurrent Users update protection
- [ ] User deletion and related data policy
- [x] Per-process login and registration rate limiting
- [ ] Trusted proxy-aware shared rate limiting
- [ ] Refresh token management
- [ ] Likes and visitor tracking endpoints

### Quality Assurance and Deployment

- [x] Initial manual integration testing
- [x] Administrator bootstrap and administrative API smoke tests
- [x] Automated HTTP, schema and integration regression tests
- [x] Release build and graceful shutdown verification
- [x] OpenAPI / Swagger documentation
- [ ] Render deployment

## 📚 Project Philosophy

The purpose of this project is not simply to deliver a working Blog API.

It is to understand how backend systems are designed, assembled, secured, tested and maintained, while developing the ability to collaborate effectively with AI-powered engineering tools.

The emphasis is on understanding architectural decisions, their benefits, limitations and trade-offs, rather than introducing complexity for its own sake.

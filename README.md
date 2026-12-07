# Blog API

A RESTful Blog API built with TypeScript, Express.js and MongoDB as part of a backend development capstone project.

The project focuses not only on implementing a functional REST API but also on exploring backend architecture, domain modeling, dependency management, application security, and AI-assisted software engineering.

**Project status:** In active development.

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

#### Required Blogs integration (Task 04)

Blogs must validate category references through the Categories existence
contract. Task 04 must also reject deletion of any category referenced by a Blog
with `409 Conflict` and coordinate reference writes with category deletion so
concurrent operations cannot leave dangling references. The current category
delete removes the document directly. The cross-module guarantee begins when
the Blogs integration implements and tests that policy.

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

Administrative workflows and additional edge cases remain to be tested.

`pnpm test` runs regression tests without MongoDB. For the MongoDB
regression suite, set `USERS_TEST_MONGO_URI` to a disposable local instance,
such as `mongodb://127.0.0.1:27017`, and run `pnpm test:integration`. The suite
uses a randomly named database and drops that database when it finishes.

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

The remaining functional modules will be implemented with the assistance of OpenAI Codex, using the existing Users module as an architectural reference.

The developer will define technical requirements, module boundaries, business rules and acceptance criteria.

Codex will assist with implementation, automated testing and documentation.

Generated code will be subject to human review and functional verification.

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

- Node.js
- pnpm
- MongoDB

### Installation

Clone the repository and install dependencies:

```bash
pnpm install
```

### Environment Configuration

Create a `.env` file using `.env.example` as a reference.

```env
NODE_ENV=development
PORT=8000
MONGODB_URI=
JWT_SECRET=
CORS_ORIGINS=http://localhost:5173
```

Generate a cryptographically random JWT secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Environment variables and credentials must not be committed to version control.

`CORS_ORIGINS` accepts a comma-separated list of HTTP(S) origins without paths or
trailing slashes. It defaults to `http://localhost:5173`. Set it to an empty
string to disable cross-origin browser access. Startup waits for the Users
unique indexes on `username` and `email` and the Categories unique name index.
It fails if existing data or indexes
prevent MongoDB from creating them.

### First Administrator

Run `pnpm build`, then supply the application environment and
`BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`,
`BOOTSTRAP_ADMIN_FIRST_NAME`, and `BOOTSTRAP_ADMIN_LAST_NAME` through your
environment or secret manager. Run `pnpm admin:bootstrap` against the intended
database before opening the API to traffic. The command creates one active
administrator if the bootstrap account and any existing administrator are
absent. Repeated and concurrent runs preserve the bootstrap account, including
after a role or activity change. A username or email already used by an ordinary
account causes a conflict. Remove the bootstrap credentials from the environment
after use.

### Authentication Rate Limits

The public login and registration endpoints have independent per-IP limits.
Login allows 10 requests per 15 minutes and registration allows 5 per hour.
Limits are held in each process. Express uses the direct peer address with the
default proxy settings, so a reverse proxy can cause clients to share a limit.

### Available Scripts

| Command | Description |
|---|---|
| `pnpm dev` | Start the development server |
| `pnpm build` | Compile TypeScript |
| `pnpm start` | Start the compiled application |
| `pnpm typecheck` | Verify TypeScript types |
| `pnpm test` | Run regression tests without MongoDB |
| `pnpm test:integration` | Run Users and Categories regression tests with disposable local MongoDB |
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
- [ ] Blogs
- [ ] Comments

### Security and Reliability

- [x] JWT authentication
- [x] Role-Based Access Control
- [x] Resource ownership
- [x] Password hashing
- [x] Administrator initialization
- [x] Concurrent Users update protection
- [ ] User deletion and related data policy
- [x] Per-process login and registration rate limiting
- [ ] Refresh token management

### Quality Assurance and Deployment

- [x] Initial manual integration testing
- [ ] Complete administrative workflow testing
- [ ] Automated unit tests
- [ ] Automated integration tests
- [ ] OpenAPI / Swagger documentation
- [ ] Render deployment

## 📚 Project Philosophy

The purpose of this project is not simply to deliver a working Blog API.

It is to understand how backend systems are designed, assembled, secured, tested and maintained, while developing the ability to collaborate effectively with AI-powered engineering tools.

The emphasis is on understanding architectural decisions, their benefits, limitations and trade-offs, rather than introducing complexity for its own sake.

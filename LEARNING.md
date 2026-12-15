# BookMySlot — Learning Log

A running record of what I'm building and learning while developing the BookMySlot backend.

Format for each entry:
- **What I built** — the concrete deliverable
- **Concepts learned** — the backend ideas that were new to me
- **Challenges** — what broke and why
- **Outcome** — how I verified it works

---

## Milestone 2 — Users Module (CRUD foundation)

**Date:** December 2026

**What I built**
A complete NestJS module for users: entity → repository → service → controller → DTO.
The module can create users in Postgres over HTTP and validates incoming data.

**Concepts learned**
- **Service** — the layer that holds business logic, separate from HTTP.
- **Module** — a box that declares what belongs to a feature (providers, controllers, imports, exports).
- **Dependency injection** — NestJS creates classes and hands them to whoever needs them; I don't `new` anything.
- **Repository pattern** — a separate class whose only job is talking to the DB. TypeORM generates it for me via `@InjectRepository(User)`.
- **`TypeOrmModule.forFeature([User])`** — how a module declares "I use this table, give me its repository".
- **Controller** — the class that maps HTTP routes to service calls.
- **DTO (Data Transfer Object)** — a class describing the shape of request data, with validation decorators. The `ValidationPipe` enforces them at runtime.
- **ValidationPipe** — global pipe that rejects bad input before the controller runs, returning 400 with a readable message.
- **`forbidNonWhitelisted: true`** — unknown fields are rejected, not silently ignored. Defense against mass-assignment.

**Challenges**
- A route registered as `/v1/v1/users` because `@Controller('v1/users')` duplicated the global `v1` prefix. Lesson: **controllers declare resource paths, not version prefixes** — the version belongs in `main.ts` via `setGlobalPrefix`.
- A DTO file named `user.dto.ts` didn't match the import `./dto/create-user.dto`, so `ValidationPipe` treated the body as an empty type and rejected every field with "property X should not exist". Lesson: **if the DTO isn't loaded, validation fails with a confusing message** — check the file path first.
- Duplicate email request returned a 500. Lesson: **an unhandled DB error is a 500** — but a business-rule violation should be a 400/409. That fix belongs in the service layer (coming with Auth).

**Outcome**
- `POST /v1/users` → 201 with the created user.
- Invalid email → 400 with `"email must be a valid email address"`.
- Missing field → 400 with a length message.
- Unknown field → 400 with `"property isAdmin should not exist"`.
- User verified in Postgres via `psql`.

---

## Milestone 1 — Foundations, database, infrastructure

**Date:** December 2026

**What I built**
- NestJS 11 app on CommonJS + Jest (not the newer ESM+Vitest default, because tutorials and docs still target it).
- PostgreSQL 18.4 locally. Schema #1 migrated: `users`, `sessions`, `institutions`, `branches`, `memberships`.
- TypeORM wired with `ConfigModule` (env), `data-source.ts` (CLI migrations), and `typeorm.config.ts` (runtime app).
- Global `main.ts` setup: `/v1` prefix, `ValidationPipe`, CORS, Swagger at `/docs`.

**Concepts learned**
- **NestJS vs Express** — Express gives freedom; NestJS gives structure. Modules, services, controllers, guards, pipes are enforced patterns.
- **TypeORM migrations** — the schema is defined by hand-written migration files, not `synchronize: true`. Every change is explicit and reversible.
- **`timestamptz`** — Postgres stores timestamps with timezone; never store naive local time.
- **`citext`** — case-insensitive text column. Used for `email` so `John@x.com` and `john@x.com` are the same user.
- **`pgcrypto` / `uuid-ossp`** — extensions providing `gen_random_uuid()` / `uuid_generate_v4()`. TypeORM auto-enabled `uuid-ossp` for `@PrimaryGeneratedColumn('uuid')`.
- **`@Index({ unique: true })`** — schema-level uniqueness guarantees, not application-level.
- **`ON DELETE CASCADE` vs `SET NULL`** — deleting an institution cascades to its branches; deleting a branch nulls out `membership.branch_id`. Chosen per relation.
- **Global `setGlobalPrefix` vs controller path** — version prefix in `main.ts`, resource path in controller. Never both.

**Challenges**
- NestJS CLI 12 refused to run on Node 22.17.0 (needs 22.22.3+). Upgraded Node to v26.
- NestJS CLI's default scaffold became ESM + Vitest (in Nest 12). Chose Nest 11 + CommonJS + Jest instead — more ecosystem support while learning.
- Trying to use **npm workspaces** in a monorepo caused **duplicate `@nestjs/core` and `@nestjs/common`** installs, which broke dependency injection and TypeScript type checking across the monorepo boundary. Failed to fix via clean reinstall, `rm -rf` of duplicate, `npm dedupe`. Final fix: **flatten the repo** — one project, one `package.json`, one `node_modules`, no workspaces. Much simpler.
- Postgres password auth failed on `localhost` (IPv6 `::1`) but worked on `127.0.0.1` (IPv4). Lesson: **`localhost` ≠ `127.0.0.1` in Postgres auth** — always use explicit IP when debugging connection issues.
- The generated migration used `uuid_generate_v4()` (from `uuid-ossp`) instead of `gen_random_uuid()` (from `pgcrypto`). My initial find/replace mangled the function name (`uuid_generate_uuid()()`) which failed at runtime. Replaced back to `uuid_generate_v4()` since TypeORM already enabled `uuid-ossp`.
- `.env` file location: NestJS reads `.env` relative to the working directory of the process. Running `npm run start:dev` from the API folder makes `.env` resolve there; running from a parent folder breaks it. Keep one `.env` at the API root.

**Outcome**
- `psql \dt` shows: `branches`, `institutions`, `memberships`, `migrations`, `sessions`, `users`.
- `npm run start:dev` boots cleanly; `GET /v1` returns "Hello World!".
- Swagger UI loads at `http://localhost:4000/docs`.

---

*(Future milestones will be added at the top of this file.)*
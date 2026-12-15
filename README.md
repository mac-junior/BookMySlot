# BookMySlot

Multi-tenant SaaS platform for appointment scheduling and physical queue management.

This is the **backend API** project — a NestJS + TypeScript + PostgreSQL service powering the customer app, web dashboard, and platform-owner dashboard.

## Tech stack

- **Backend:** NestJS 11 (CommonJS), TypeScript
- **Database:** PostgreSQL 18, TypeORM (migrations only, no `synchronize`)
- **Auth (in progress):** JWT access + refresh, Argon2 password hashing
- **Docs:** Swagger/OpenAPI at `/docs`

## What's built so far

- ✅ Foundation: NestJS app, config validation, global `/v1` prefix, Swagger, global `ValidationPipe`
- ✅ Database: schema #1 (`users`, `sessions`, `institutions`, `branches`, `memberships`) via TypeORM migrations
- ✅ Users module: full CRUD foundation with DTO validation
- 🚧 Auth module (in progress)

## Learning log

See **[LEARNING.md](./LEARNING.md)** — a chronological record of what I built, the concepts I learned, and the challenges I hit. Written as I go, for future reference and for anyone curious about the process.

## Running locally

Prerequisites:
- Node 22.22+ (or 24/26)
- PostgreSQL 16+ running locally

```bash
npm install
cp .env.example .env    # fill in your local Postgres credentials
npm run migration:run   # create the schema
npm run start:dev       # start the API
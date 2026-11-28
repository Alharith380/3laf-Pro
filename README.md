# 3laf Pro — Feed & Grain Trading Platform

[![CI](https://github.com/Alharith380/3laf-Pro/actions/workflows/ci.yml/badge.svg)](https://github.com/Alharith380/3laf-Pro/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

منصة (علاف +) لوساطة تجارة الأعلاف والحبوب: سوق بهويات مخفية بين التاجر والمجرشة والفلاح والحالب، مع حجز ذري، ودفتر حسابات لا يقبل التعديل، وتطبيق جوال يعمل دون اتصال.

A monorepo for a feed and grain brokerage. Traders, crushers, farmers, milk collectors and investors trade through an **anonymous marketplace**, while the platform handles booking, delivery, disputes, commissions, settlements and an auditable financial ledger.

## Highlights

- **Atomic booking** — `POST /deals/book` uses a row lock so the *first booking wins*; concurrent requests cannot double-book a shipment.
- **Append-only ledger** — `LedgerEntry` and `AuditEntry` are protected by database triggers that reject `UPDATE`/`DELETE`, even for the table owner (see ADR-0003 and the `append_only_guards` migration).
- **Transactional outbox** — domain events are written in the same transaction as the state change, then handled idempotently (`OutboxEvent`, `ProcessedEvent`, `IdempotencyRecord`).
- **Anonymous marketplace** — counterpart identities stay hidden; every reveal is recorded (`NameView`) with a reason.
- **Full deal lifecycle** — `PENDING_APPROVAL → APPROVED → LOADING → IN_TRANSIT → DELIVERED → CLOSED`, plus `CANCELLED` and `IN_DISPUTE`, with delivery preview and dispute decisions.
- **Money** — commissions, consignment, settlements, credit, guarantees, investor capital and profit runs, and Stripe checkout with verified webhooks.
- **Role-based access** — `OWNER`, `OFFICE_MANAGER`, `FINANCE_MANAGER`, `TRADER`, `CRUSHER`, `FARMER`, `MILK_COLLECTOR`, `INVESTOR`.
- **Architecture enforced by tooling** — feature-first Clean Architecture; `dependency-cruiser` fails the lint if a feature imports another feature's internals or a layer is crossed.
- **Contract-first API** — OpenAPI spec in `contracts/`, generated clients, a mock server and contract checks shared by web and mobile.

## Stack

| Part | Technology |
|------|------------|
| API (`apps/backend/api`) | NestJS, Prisma, PostgreSQL, Jest (unit + e2e), Stripe |
| Web (`apps/web`) | Next.js, TypeScript, Vitest |
| Mobile (`apps/mobile`) | Expo Router, React Native, Arabic (RTL), offline-first |
| Tooling | pnpm workspaces (web, mobile), npm (API), OpenAPI, dependency-cruiser, GitHub Actions |

## Repository layout

```
apps/
  backend/api/     NestJS API — src/features/<feature>/{domain,application,infrastructure,presentation}
  web/             Next.js admin & portal
  mobile/          Expo mobile app
contracts/         OpenAPI spec and generator config
```

API features: `auth`, `users`, `deals`, `shipment`, `delivery`, `disputes`, `materials`, `prices`, `ledger`, `commissions`, `payments`, `settlements`, `consignment`, `credit`, `guarantees`, `farmer`, `investors`, `notifications`, `outbox`, `audit`, `reports`, `media`, `settings`.

## Getting started

Requirements: Node.js 20+, [pnpm](https://pnpm.io) (via `corepack enable`). No Docker needed — an embedded PostgreSQL is used for local development.

```bash
# Web and mobile (pnpm workspace, from the repo root)
corepack enable
pnpm install --frozen-lockfile

# Backend (standalone npm project)
cd apps/backend/api
npm ci
cp .env.example .env          # set JWT_SECRET and Stripe test keys
npm run db:local              # embedded PostgreSQL (leave running)
npm run prisma:deploy         # apply migrations
npm run db:seed               # development seed data
npm run start:dev             # http://localhost:3000/api/v1
```

```bash
# Web (from the repo root)
pnpm --filter @platform/web dev

# Mobile — run against the mock API, or the real backend
pnpm --filter @platform/mobile mock:api
pnpm --filter @platform/mobile start -- --lan --clear
```

## Tests and checks

```bash
# Backend — from apps/backend/api
npm test                 # unit tests (state machines, value objects, delivery preview, outbox handlers)
npm run test:e2e         # e2e against a real PostgreSQL: delivery, ledger, outbox → dispute, security, contracts
npm run lint:arch        # architecture boundaries (dependency-cruiser)

# Web and mobile — from the repo root
pnpm --filter @platform/web test
pnpm --filter @platform/web typecheck
pnpm --filter @platform/mobile typecheck
```

See [`apps/backend/api/README.md`](apps/backend/api/README.md) for the database and test setup in detail.

## Configuration

Copy `apps/backend/api/.env.example` to `.env`. Key variables: `DATABASE_URL`, `JWT_SECRET`, `JWT_TTL_SECONDS`, `PORT`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL`. Never commit `.env` files — they are git-ignored.

## License

MIT — see [LICENSE](LICENSE).

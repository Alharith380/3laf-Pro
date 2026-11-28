# W1 Web Handover

## Scope

This application contains the complete W1 Next.js administration frontend. W1 does not implement the NestJS backend or PostgreSQL models.

## Shared foundation

- HTTP client: `src/lib/api.ts`
- Authentication cache: `src/shared/lib/auth-store.ts`
- Permission matrix: `src/shared/lib/permissions.ts`
- Error mapping: `src/shared/lib/error-map.ts`
- Integer formatters: `src/shared/lib/format.ts`
- Shared async, empty, table, and status UI: `src/shared/ui/**`

## Feature-first implementation

- Users: `src/features/users`
- Materials and prices: `src/features/materials`, `src/features/prices`
- Credit and settings: `src/features/credit`, `src/features/settings`
- Shipments: `src/features/shipment`
- Deals: `src/features/deals`
- Delivery: `src/features/delivery`
- Disputes: `src/features/disputes`
- Ledger: `src/features/ledger`
- Payments: `src/features/payments`
- Commissions: `src/features/commissions`
- Settlements: `src/features/settlements`
- Guarantees and consignment: `src/features/guarantees`, `src/features/consignment`
- Reports and audit: `src/features/reports`, `src/features/audit`

## Commands

## Local demo

- Demo mode is enabled with `NEXT_PUBLIC_MOCK_API=1`.
- Start with `pnpm.cmd --filter @platform/web dev`.
- Demo script: `pnpm.cmd --filter @platform/web dev:demo`.

- `pnpm --filter @platform/web test`
- `pnpm --filter @platform/web build`
- `pnpm --filter @platform/web route:parity`

## Contract

The backend remains the source of truth. OpenAPI and endpoint documentation are maintained in the repository contracts outside this app.

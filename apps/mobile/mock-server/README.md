# Mobile Mock API

Mock API محلي بلا اعتماديات خارجية لاختبار واجهات الموبايل. يستهلك المسارات نفسها التي يولّدها تطبيق الموبايل من `contracts/openapi.yaml`.

## التشغيل

من جذر المشروع:

```powershell
pnpm --filter @platform/mobile run mock:api
```

يعمل الخادم افتراضياً على `http://0.0.0.0:3001/api/v1`. يمكن تغيير المنفذ عبر متغير البيئة `PORT`.

In another terminal, start Expo:

```powershell
pnpm --filter @platform/mobile run start -- --lan --clear
```

## Demo accounts

All accounts use password `123456`.

| Role | Phone |
|---|---|
| Trader | `0991111111` |
| Crusher | `0992222222` |
| Farmer | `0993333333` |
| Collector | `0994444444` |
| Rejected account | `0997777777` |

The pending account (`0995555555`) returns `ACCOUNT_PENDING`; the frozen account (`0996666666`) returns `ACCOUNT_FROZEN`.

## Notes

- Data is seeded from `data.json` and kept in memory.
- Restarting the server restores the original data.
- Media upload returns a mock media ID without storing the uploaded file.
- Sensitive `POST` mutations require an `Idempotency-Key`. Replaying the same key with the same request returns the original response; reusing it with a different request returns `409 IDEMPOTENCY_CONFLICT`.
- Collection endpoints are role/party scoped, and market responses omit delivery addresses and vehicle/driver identity fields.
- The contract notification path is `PATCH /notifications/:id/read`; the legacy `PATCH /notifications/:id` path remains supported.

## Smoke test

From the repository root:

```powershell
pnpm --filter @platform/mobile run test
```

The test starts the mock on an ephemeral port, runs all checks, and always stops the server. It exits with status `0` when every check passes and non-zero on the first failure.

# Mobile Application — علاف +

تطبيق Expo Router ميداني بالعربية (RTL) لأدوار **التاجر، المجرشة، الفلاح، والحالب**. يستخدم هوية التصميم الموجودة في `dizi/`، ويعتمد على عقد `contracts/openapi.yaml` في الجذر.

## التثبيت

نفّذ التثبيت من جذر المونوريبو مرة واحدة:

```bash
corepack enable
pnpm install --frozen-lockfile
```

## الأوامر

```bash
pnpm --filter @platform/mobile run start
pnpm --filter @platform/mobile run typecheck
pnpm --filter @platform/mobile run doctor
pnpm --filter @platform/mobile run build
pnpm --filter @platform/mobile run generate-clients
pnpm --filter @platform/mobile run contract:check
```

## اختبار التطبيق بدون الباك

شغّل Mock API:

```bash
pnpm --filter @platform/mobile run mock:api
```

وشغّل Expo في نافذة ثانية:

```bash
pnpm --filter @platform/mobile run start -- --lan --clear
```

يعمل Mock API افتراضياً على `http://localhost:3001/api/v1`. على جهاز فعلي، عدّل `EXPO_PUBLIC_API_ORIGIN` في `apps/mobile/.env` ليشمل عنوان LAN للجهاز.

## الاختبار الآلي

```bash
pnpm --filter @platform/mobile run test
```

يشغّل الاختبار خادماً على منفذ مؤقت، ويتحقق من المصادقة، وتكرار الطلبات، وعزل الصلاحيات، وخصوصية السوق، ثم يوقف الخادم تلقائياً.

الحسابات الجاهزة وكلمة المرور `123456`:

| الدور | رقم الهاتف |
|---|---|
| تاجر | `0991111111` |
| مجرشة | `0992222222` |
| فلاح | `0993333333` |
| حالب | `0994444444` |
| حساب مرفوض | `0997777777` |

راجع `mock-server/README.md` و`docs/MOBILE-HANDOVER.md` للتفاصيل.

# Mobile Handover

## التشغيل

نفّذ التثبيت من جذر المشروع:

```bash
corepack enable
pnpm install --frozen-lockfile
cp apps/mobile/.env.example apps/mobile/.env
pnpm --filter @platform/mobile run start
```

التطبيق يتصل بالباك الحقيقي (NestJS) على المنفذ **3000**، وليس بخادم الـ mock على 3001:

- محاكي iOS: `http://localhost:3000/api/v1`
- محاكي Android: `http://10.0.2.2:3000/api/v1`
- جهاز حقيقي: `EXPO_PUBLIC_API_ORIGIN=http://192.168.100.51:3000` (عنوان LAN للجهاز الذي يشغّل API)، ويمكن تعديله في `.env`.
- يمكن بدلاً من ذلك ضبط `EXPO_PUBLIC_API_URL` بالرابط الكامل المنتهي بـ `/api/v1`.

## الفحص والبناء

```bash
pnpm --filter @platform/mobile run typecheck
pnpm --filter @platform/mobile run doctor
pnpm --filter @platform/mobile run deps:check
pnpm --filter @platform/mobile run contract:generate
pnpm --filter @platform/mobile run contract:check
pnpm --filter @platform/mobile run test:live
pnpm --filter @platform/mobile run build
pnpm --filter @platform/mobile run android
pnpm --filter @platform/mobile run ios
```

`test:live` يتحقق من الباك الحقيقي على `http://localhost:3000/api/v1` (ويمكن تغيير العنوان عبر متغير البيئة `LIVE_API_BASE`) — يختبر تسجيل دخول المستثمر، ملفه وصفقاته وأرباحه، عزل الأدوار، تسجيل مستثمر بحد 50$، حساب المزارع، رفع الوسائط JSON، والإشعارات.

## الاختبار المحلي بدون NestJS

نافذة PowerShell أولى:

```powershell
pnpm --filter @platform/mobile run mock:api
```

نافذة ثانية:

```powershell
pnpm --filter @platform/mobile run start -- --lan --clear
```

يخدم `mock-server/server.mjs` عقد `/api/v1` ببيانات قابلة لإعادة الضبط عند إعادة تشغيله. حسابات الأدوار الأربعة وكلمة المرور `123456` موضحة في `mock-server/README.md`. الـ mock مخصص لاختبار الواجهة فقط؛ التطبيق المُعدّ `.env` يشير إلى الباك الحقيقي.

للتشغيل الآلي الكامل:

```powershell
pnpm --filter @platform/mobile run test
```

## الشاشات والأدوار

| الدور | المسارات |
|---|---|
| عام | `/login`, `/register-request`, `/pending-approval`, `/frozen`, `/rejected` |
| تاجر | `/shipments`, `/shipment-form`, `/shipment-detail`, `/market`, `/book-shipment`, `/deals`, `/deal-detail`, `/dispute-new`, `/dispute-detail` |
| مجرشة | `/market`, `/book-shipment`, `/deals`, `/deal-detail`, `/dispute-new`, `/dispute-detail`, `/delivery-receive` |
| فلاح | `/account`, `/feed-request`, `/consignment-drop` |
| حالب | `/farmers`, `/guarantee-list`, `/guarantee-sign`, `/collect-debt`, `/commission` |
| مستثمر | `/investment`, `/investor-deals`, `/investor-profits` |
| الكل | `/home`, `/notifications`, `/profile` |

حساب المستثمر التجريبي: `+966500000015` / `Admin#1234` (رأس مال `POSTED`).

## طبقات التنفيذ

- `src/app`: المسارات وحراس الأدوار.
- `src/features`: المجال، وحالات الاستخدام، والعرض حسب الميزة (بما فيها `features/investor`).
- `src/shared`: HTTP، الاستعلامات، التخزين، طابور عدم الاتصال، الوسائط، الإشعارات، ومكونات الواجهة.
- `src/generated/contract.ts`: مولّد آلياً من `contracts/openapi.yaml` في جذر المشروع؛ لا يُعدّل يدوياً. المولّد يزيل بادئة `/api/v1` من المسارات لأن `API_BASE_URL` تتضمنها بالفعل.

## الضوابط المهمة

- التوكن يُحفظ عند تسجيل الدخول عبر `setSession` في `expo-secure-store` على الأجهزة، و`localStorage` على الويب؛ ثم يقرأه `http-client` لإرسال رأس `Authorization`. (الادعاء القديم بأنه في `expo-secure-store` فقط كان غير دقيق.)
- كل عملية حساسة ترسل `Idempotency-Key` ثابتة مع المسودة أو المحاولة.
- العمليات غير الهدّامة فقط تدخل `feed.queue.v1` وتُعاد عند عودة الشبكة.
- `POST /delivery/:dealId/confirm` لا يدخل الطابور ولا يعاد تلقائياً.
- الصور تُقرأ كـ base64 وتُرفع فوراً إلى `/media` بصيغة JSON `{fileName, contentBase64}`، وتُخزن المعرفات فقط.
- لا يحسب التطبيق عمولة أو رصيداً محلياً؛ القيم المالية تأتي من الخادم (بالسنتات والكيلوغرامات الصحيحة).
- لا تظهر أسماء الأطراف أو مواقعهم في واجهات المشتري.

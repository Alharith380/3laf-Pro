# المصادقة — ملاحظات التنفيذ (الويب فقط)

## القرار الحالي
- العقد `contracts/openapi.yaml` **لا يحتوي** نقاط OTP، ويمنع SMS/واتساب في النسخة الأولى.
- بناءً على قرار المنتج، خطوة OTP في `src/features/auth` **محاكاة كاملة في الفرونت** (`src/features/auth/otp-mock.ts`):
  - لا ترسل أي طلب للباك، ولا تستخدم أي نقطة غير موجودة في العقد.
  - الرمز التجريبي `123456`، صالح 5 دقائق، مهلة إعادة إرسال 60 ثانية، حد أقصى 5 محاولات.
  - تُحفظ حالة الرمز في `sessionStorage` فقط، وتُحذف عند النجاح.
  - تظهر رسالة صريحة للمستخدم بأن الخطوة تجريبية داخل الواجهة.

## ما يستخدمه الويب فعلياً من العقد
- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/resubmit`

جميع الطلبات تمر عبر `src/lib/api.ts`، والأخطاء تُترجم من `error.code` عبر `src/shared/lib/error-map.ts`.

## التوجيه بعد الدخول
`landingRoute()` في `src/features/auth/session.ts` هو المصدر الوحيد للقرار:

| الحالة | المسار |
|---|---|
| `REJECTED` | `/auth/resubmit` (الشاشة الوحيدة المسموحة) |
| `PENDING` | `/account-pending` |
| `FROZEN` | `/account-frozen` |
| أدوار الإدارة | `/admin` |
| الأدوار الميدانية | `/portal` |

## عند اعتماد OTP لاحقاً
1. تُضافة النقاط والأكواد إلى `contracts/openapi.yaml` أولاً ويُبلَّغ الفريق.
2. يُستبدل `verifyDemoOtp()` / `sendDemoOtp()` باستدعاءات `api.post` داخل `RegisterForm` فقط.
3. تُحذف رسالة «تحقق تجريبي» و`DEMO_OTP_CODE` من الواجهة.

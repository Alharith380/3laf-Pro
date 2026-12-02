# عقد الـ API: منصة تجارة الأعلاف والحبوب (Feed & Grain Platform)

**المرجع الوحيد بين:** الباك (NestJS) · الويب (Next.js) · الموبايل (Expo)
**النسخة الآلية:** `contracts/openapi.yaml`، والواجهات تستخدم الأنواع المولّدة منها
**المراجع المشتركة:** هذا الملف و`ARCHITECTURE.md` وملفات السبرنتات الثلاثة

> مبني على `SPS-A.pdf` ووثيقة `SRS` (الإصدار 4)، وعلى **«قصة منصة تجارة الأعلاف — ماذا يفعل كل مستخدم وما الذي ينقص»** التي أضافت: التحقق الخارجي للسيارة، إعادة العرض بعد الـ 72 ساعة، إعادة فتح مهلة النزاع، إعادة تعيين كلمة المرور، تأجيل التسوية أثناء التجميد، الرصيد السالب للفلاح، ونتيجة الدفع الإلكتروني. رموز المتطلبات (مثل `SHP-3`) مذكورة لتسهيل التتبع.

---

## الحرية والالتزام

**لك حرية في:** التنفيذ الداخلي (الباك) والتصميم (الويب والموبايل) ما دام العقد كما هو هنا.

**ملتزم حرفياً بـ:**
- مسارات الـ endpoints وأشكال الطلب والاستجابة وأكواد الأخطاء والقيم الثابتة (Enums).
- **أي تغيير على أي endpoint يتم هنا أولاً ثم يُبلَّغ الفريق، ولا يُغيَّر في الكود قبل ذلك.**
- رموز المتطلبات بين الأقواس (مثل `SHP-3`) وُضعت لتسهيل التتبع فقط.

---

## 🗺️ أين يُنفَّذ كل قسم

(س = سبرنت. "قراءة" في الويب تعني بوابة الأطراف `(portal)` بلا أي عملية كتابة.)

| القسم | الباك | الويب | الموبايل |
|---|---|---|---|
| 2. المصادقة والحساب `/auth` | B1 · س1 | W1 + W2 · س1 | س1 |
| 3. المستخدمون `/users` | B2 · س1 | W1 · س1 | — |
| 4. المواد والأسعار | B1 · س2 | W1 · س2، وW2 قراءة السعر س2 | قراءة السعر س2 |
| 5. الشحنات `/shipments` | B1 · س3 | W1 · س3، وW2 قراءة س3 | س3 |
| 6. الحجز والصفقة `/deals` | B1 · س4 | W1 · س4، وW2 قراءة السوق س3 والصفقات س4 | السوق س3، والحجز والصفقات س4 |
| 7. التسليم والاستلام `/delivery` | B1 · س5 | W1 · س5، وW2 قراءة س5 | س5 |
| 8. النزاعات `/disputes` | B1 · س6 | W1 · س6، وW2 قراءة س6 | س6 |
| 9. دفتر الأستاذ `/ledger` | B2 · س4 | W1 · س5، وW2 كشف الحساب س5 | — |
| 10. الدفعات `/payments` | B2 · س5 | W1 · س5 | — |
| 11. العمولات `/commissions` | B2 · س5 | W1 · س5 | — |
| 12. التسوية `/settlements` | B2 · س6 | W1 · س6، وW2 حساب الاستلام س6 | — |
| 13. الفلاحون والكفالات والائتمان | B2 · س2 (الائتمان) وس3 (الفلاح والكفالات) وس7 (التحصيل والاستدعاء) | W1 · س2 (الائتمان) وس7 (الكفالات)، وW2 قراءة س7 | س7 |
| 14. البيع بالأمانة `/consignments` | B1 + B2 · س7 | W1 · س7، وW2 قراءة س7 | س7 |
| 15. الإشعارات `/notifications` | B2 · س2 (التغطية الكاملة س8) | W2 · س2 | س2 |
| 16. التقارير والسجل وأسماء الأطراف | B2 · س8 (سجل التدقيق س1) | W1 · س8 (مشاهدة الأسماء س3) | — |
| 17. الوسائط `/media` والصحة | B1 · س3 (`/health` س1) | — | س3 |
| 18. الإعدادات `/settings` | B1 · س1 وس2 | W1 · س2 | — |

---

## 📑 الفهرس

1. 📐 قواعد عامة
2. 🔐 المصادقة والحساب `/auth`
3. 👥 المستخدمون `/users` (إدارة)
4. 🌾 المواد والأسعار
5. 🚚 الشحنات `/shipments` (SHP)
6. 🤝 الحجز والصفقة `/deals` (ORD)
7. 📦 التسليم والاستلام `/delivery` (DLV)
8. ⚖️ النزاعات `/disputes` (DSP)
9. 📒 دفتر الأستاذ `/ledger` (LED — للإدارة فقط)
10. 💵 الدفعات `/payments` (PAY — FINANCE_MANAGER)
11. 💰 العمولات `/commissions` (COM)
12. 🗓️ التسوية `/settlements` (STL)
13. 🧑‍🌾 الفلاحون والكفالات والائتمان (FRM / GUA / CRD)
14. 🧺 البيع بالأمانة `/consignments` (CON)
15. 🔔 الإشعارات `/notifications` (NTF)
16. 📊 التقارير والسجل وأسماء الأطراف (RPT / AUD)
17. 🖼️ الوسائط `/media` والصحة
18. ⚙️ الإعدادات `/settings` (كتابة: OWNER فقط)
19. 🛡️ مصفوفة الصلاحيات المختصرة

---

## 1. 📐 قواعد عامة

- **Base URL:** `/api/v1`
- **الصيغة:** JSON فقط، والترميز UTF-8. الواجهة عربية RTL.
- **المصادقة:** JWT في الترويسة `Authorization: Bearer <token>`.
- **التواريخ:** ISO 8601 بتوقيت UTC، مثل `2026-11-10T05:00:00.000Z`.
- **المعرّفات:** `id` نصي (CUID). لا تُقبل معرّفات من الـ body لتحديد الطرف الحالي.
- **المال:** عدد صحيح بـ**السنت** بالدولار (`750000` = 7,500$). ممنوع العشرية والفاصلة العائمة (LED-4).
- **الوزن:** عدد صحيح بـ**الكيلوغرام** (`25000` = 25 طناً). المحاسبة على الوزن المستلم (DLV-2).
- **النسب:** عدد صحيح بـ**نقطة أساس** (`250` = 2.5%).
- **الصفحات:** القوائم الطويلة تقبل `?page=1&limit=20` وتعيد `meta`.
- **التكرار:** العمليات الحساسة تقبل ترويسة `Idempotency-Key`؛ تسجيل الدفع يرفض مرجعاً مكرراً (PAY-2).

### شكل الاستجابة الناجحة
```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 134 } }
```
`meta` موجودة في القوائم فقط.

### شكل الخطأ
```json
{ "success": false, "error": { "code": "SHIPMENT_ALREADY_BOOKED", "message": "الشحنة محجوزة لطرف آخر", "details": [] } }
```

### رموز الأخطاء
| HTTP | code | المعنى |
|---|---|---|
| 400 | `BAD_REQUEST` | طلب غير مفهوم |
| 401 | `UNAUTHORIZED` | غير مسجّل دخول أو التوكن منتهٍ |
| 403 | `FORBIDDEN` | الدور لا يملك الصلاحية |
| 403 | `ACCOUNT_PENDING` | الحساب بانتظار موافقة مدير المكتب (USR-1) |
| 403 | `ACCOUNT_FROZEN` | «حسابك مجمَّد، يرجى التواصل مع الإدارة» (USR-3) |
| 403 | `NOT_DEAL_PARTY` | الطرف ليس أحد طرفي الصفقة |
| 403 | `NAME_VIEW_NOT_ALLOWED` | محاولة الاطلاع على هوية طرف من غير الإدارة |
| 404 | `NOT_FOUND` | العنصر غير موجود |
| 409 | `DUPLICATE_PHONE` | رقم الهاتف مسجّل مسبقاً |
| 409 | `SHIPMENT_ALREADY_BOOKED` | الشحنة محجوزة بالفعل (أول حجز يربح، ORD-2) |
| 409 | `SHIPMENT_NOT_LISTED` | الشحنة ليست معروضة للحجز |
| 409 | `DUPLICATE_PAYMENT_REFERENCE` | رقم الدفعة المرجعي مستعمل (PAY-2) |
| 409 | `IDEMPOTENCY_CONFLICT` | نفس المفتاح بطلب مختلف |
| 409 | `DUPLICATE_ENTRY` | قيد/عملية مكررة ضمن نفس المرجع |
| 409 | `UNKNOWN_PAYMENT_RECEIVER` | دفعة بلا مستحق معروف ⇒ حساب معلّق (PAY-2) |
| 409 | `DUPLICATE_PAYMENT_RESULT` | نتيجة دفع مكررة بمرجع واحد ⇒ تُرفض أصلاً (PAY-4) |
| 410 | `SHIPMENT_EXPIRED` | انتهت مدة عرض الشحنة (افتراضي 72 ساعة) |
| 503 | `VEHICLE_CHECK_UNAVAILABLE` | واجهة التحقق الخارجية معطّلة أو بطيئة؛ حاول لاحقاً أو اطلب تجاوز المكتب (VEH-2) |
| 422 | `VALIDATION_ERROR` | بيانات ناقصة أو خاطئة، والتفاصيل في `details` |
| 422 | `INVALID_TRANSITION` | انتقال حالة غير مسموح به في آلة الحالات |
| 422 | `PRICE_NOT_APPROVED` | لا يوجد سعر معتمد لهذه المادة/الدرجة (PRC-1) |
| 422 | `CREDIT_LIMIT_EXCEEDED` | الشراء بالأجل يتجاوز سقف المجرشة (ORD-5، CRD-1) |
| 422 | `CREDIT_ACCOUNT_FROZEN` | حساب المجرشة مجمد للتأخر (CRD-2) |
| 422 | `NO_ACTIVE_GUARANTEE` | الفلاح ليس لديه كفيل نافذ (GUA-2) |
| 422 | `GUARANTEE_CAP_EXCEEDED` | الطلب يتجاوز الفرق المتبقي من سقف الكفالة (GUA-2) |
| 422 | `APPROVAL_REQUIRED` | لا تحميل قبل اعتماد الصفقة (ORD-4) |
| 422 | `CANNOT_CANCEL_AFTER_LOADING` | الإلغاء بعد التحميل يحتاج موافقة الإدارة وغرامة (ORD-6) |
| 422 | `WEIGHT_MISMATCH` | فارق الوزن فوق التفاوت المسموح ⇒ نزاع (DLV-3) |
| 422 | `EVIDENCE_REQUIRED` | النزاع يحتاج صوراً أو وزناً كدليل (DSP-2) |
| 422 | `DISPUTE_WINDOW_CLOSED` | انقضت مهلة فتح النزاع (24 ساعة) |
| 422 | `AMOUNT_HELD_FOR_DISPUTE` | جزء من المبلغ محجوز لنزاع (DSP-4) |
| 422 | `SETTLEMENT_NOT_DUE` | لم يحن موعد التسوية بعد |
| 422 | `SETTLEMENT_APPROVAL_REQUIRED` | المبلغ فوق سقف المالك (STL-3) |
| 422 | `PASSWORD_RECHECK_REQUIRED` | يلزم إدخال كلمة المرور مجدداً (GUA-1، STL-5) |
| 422 | `PAYOUT_CHANGE_FROZEN` | تغيير حساب الاستلام في فترة التجميد 24 ساعة (STL-5) |
| 422 | `NO_ADVANCE_ALLOWED` | لا سلفة على الأمانة في النسخة الأولى (CON-5) |
| 422 | `VEHICLE_MISMATCH` | بيانات السيارة لا تتطابق مع سجل التحقق الخارجي (VEH-3) |
| 422 | `VERIFICATION_REQUIRED` | لا يُعرض للحجز قبل تجاوز التحقق الخارجي (VEH-1) |
| 422 | `RELIST_APPROVAL_REQUIRED` | إعادة العرض بعد الانتهاء تنتظر موافقة المكتب (SHP-5) |
| 422 | `DISPUTE_REOPEN_NOT_ALLOWED` | فتح النزاع خارج المهلة يحتاج موافقة المالك (DSP-6) |

### القيم الثابتة (Enums)
| الاسم | القيم |
|---|---|
| `role` | `OWNER` `OFFICE_MANAGER` `FINANCE_MANAGER` `TRADER` `CRUSHER` `FARMER` `MILK_COLLECTOR` |
| `AccountStatus` | `PENDING` `ACTIVE` `FROZEN` `REJECTED` |
| `MaterialStatus` | `ACTIVE` `INACTIVE` |
| `Grade` | `FIRST` `SECOND` `THIRD` |
| `Cleanliness` | `NONE` `CLEAN` `ACCEPTABLE` |
| `ShipmentStatus` | `REGISTERED` `APPROVED` `REJECTED` `LISTED` `BOOKED` `LOADING` `IN_TRANSIT` `DELIVERED` `CLOSED` `CANCELLED` `IN_DISPUTE` `EXPIRED` `RELIST_REQUESTED` |
| `VerificationStatus` | `NOT_CHECKED` `PENDING` `VERIFIED` `MISMATCH` `NOT_FOUND` `UNAVAILABLE` `OVERRIDE` |
| `DealStatus` | `PENDING_APPROVAL` `APPROVED` `LOADING` `IN_TRANSIT` `DELIVERED` `CLOSED` `CANCELLED` `IN_DISPUTE` |
| `PaymentStatus` | `UNPAID` `PARTIALLY_PAID` `PAID` `OVERPAID` `REFUNDED` |
| `PaymentRecordStatus` | `PENDING` `CONFIRMED` `FAILED` `UNKNOWN` |
| `PaymentMethod` | `CASH` `TRANSFER` `WALLET` |
| `DisputeStatus` | `OPEN` `UNDER_REVIEW` `RESOLVED` `REJECTED` |
| `DisputeDecision` | `ACCEPT` `DEDUCT` `RETURN` `REJECT` |
| `GuaranteeStatus` | `DRAFT` `ACTIVE` `EXHAUSTED` `CANCELLED` |
| `DebtStatus` | `OPEN` `PARTIALLY_PAID` `COLLECTED` `GUARANTEE_CALLED` |
| `CreditStatus` | `OK` `WARNING` `FROZEN` |
| `SettlementStatus` | `SCHEDULED` `IN_REVIEW` `DEFERRED` `EXECUTED` `FAILED` |
| `ConsignmentStatus` | `RECEIVED` `LISTED` `SOLD` `SETTLED` `CANCELLED` |
| `LedgerAccount` | `CRUSHER_RECEIVABLE` `FARMER_RECEIVABLE` `TRADER_PAYABLE` `COLLECTOR_PAYABLE` `FARMER_BALANCE` `BROKERAGE_FEE` `CONSIGNMENT_FEE` `COLLECTOR_FEE` `CASH_BANK` `SUSPENSE` `DISPUTE_HOLD` |

### الإعدادات المعتمدة (القيم النهائية)

هذه هي القيم المرسلة في `Policy` عند التهيئة. الثوابت في `constants.ts` هي الـ fallback، و`getPolicy(key, at)` يقرأ القيمة النافذة بتاريخها.

| الإعداد | القيمة النهائية | المرجع |
|---|---|---|
| تفاوت الوزن المسموح | `toleranceBps = 50` (0.5%) | ن-11 |
| مهلة التأكيد التلقائي بعد الوصول | `autoConfirmHours = 48` | ن-12 |
| مهلة فتح النزاع يدوياً | `disputeWindowHours = 24` | DSP-1 |
| انتهاء الشحنة غير المحجوزة | `shipmentExpiryHours = 72` | ن-8 |
| تجميد الائتمان بعد التأخر | `overdueFreezeDays = 7` | CRD-2 |
| مواعيد التسوية | `settlementWeekdays = [1,4]` (الإثنين والخميس) | STL-1 |
| تجميد الصرف بعد تغيير الحساب | `payoutFreezeHours = 24` | STL-5 |
| سقف ائتمان المجرشة | 10,000,000 سنت (100,000$) | CRD-1 |
| سقف التعرّض الكلي | 100,000,000 سنت (1,000,000$) | STL-2 |
| سقف الكفالة | 5,000,000 سنت (50,000$) | GUA-1 |
| نسب العمولات (وساطة/أمانة/حالب) | 200 bps · 700 bps · 100 bps | COM-1 |
| سقف موافقة المالك على التسوية | 10,000,000 سنت (100,000$) | STL-3 |
| غرامة الإلغاء بعد التحميل | 100 bps من قيمة الصفقة | ORD-6 |
| TTL التوكن | 43,200 ثانية، بلا refresh token في v1 | — |

---

## 2. 🔐 المصادقة والحساب `/auth`

**التنفيذ:** باك B1 · س1 · ويب W1 + W2 · س1 · موبايل س1

| Method | Path | من يستخدمه | الوصف |
|---|---|---|---|
| POST | `/auth/register` | عام | طلب تسجيل جديد ⇒ الحالة `PENDING` (USR-1) |
| POST | `/auth/login` | عام | تسجيل الدخول لكل الأدوار برقم الهاتف وكلمة المرور |
| GET | `/auth/me` | الكل | بيانات المستخدم الحالي ودوره وحالة حسابه |
| PATCH | `/auth/me` | الكل | تعديل الملف الشخصي |
| POST | `/auth/change-password` | الكل | تغيير كلمة السر |
| POST | `/auth/recheck-password` | الحالب / طرف التسوية | إعادة إدخال كلمة المرور قبل توقيع كفالة أو تغيير حساب |
| POST | `/auth/resubmit` | صاحب طلب `REJECTED` | تصحيح بيانات الهوية وإعادة إرسال الطلب ⇒ `PENDING` (USR-4) |

**POST `/auth/register`**
```json
// الطلب
{ "fullName": "أحمد علي", "phone": "0933123456", "password": "******", "role": "TRADER", "companyName": "مؤسسة النور" }
// الاستجابة data
{ "userId": "..", "status": "PENDING", "message": "طلبك بانتظار موافقة مدير المكتب" }
```
`role` يقبل الأدوار الميدانية الأربعة فقط (`TRADER`, `CRUSHER`, `FARMER`, `MILK_COLLECTOR`). الأدوار الإدارية تُنشأ من `/users`. الأخطاء: `DUPLICATE_PHONE`, `VALIDATION_ERROR`.

**POST `/auth/login`**
```json
{ "phone": "0933123456", "password": "******" }
// الاستجابة data
{ "user": { "id": "..", "fullName": "..", "role": "TRADER", "status": "ACTIVE" }, "token": "jwt" }
```
حساب `PENDING` يعيد `ACCOUNT_PENDING`، و`FROZEN` يعيد `ACCOUNT_FROZEN`. حساب `REJECTED` **ينجح الدخول** بتوكن صالح لكن الواجهة تحبسه في شاشة الرفض: يقرأ `rejectionReason` من `GET /auth/me` ولا تُفتح أمامه أي شاشة غير `POST /auth/resubmit` حتى تعود حالته `PENDING`.

**POST `/auth/resubmit`** (مصادقة التوكن نفسها — الحساب محبوس في شاشة الرفض)
```json
// الطلب — يصحّح بيانات الهوية المرفوضة فقط
{ "fullName": "..", "phone": "..", "companyName": ".." }
// الاستجابة data
{ "status": "PENDING", "rejectionReason": "بيانات الهوية غير مطابقة", "message": "أُعيد إرسال طلبك إلى مدير المكتب" }
```
- الشاشة الوحيدة المفتوحة لحساب `REJECTED`، وسبب الرفض الأخير يُقرأ من `GET /auth/me` في حقل `rejectionReason` ويُعرض فوق النموذج.
- لا يقبل إلا دور ميداني وحساب `REJECTED`؛ أي حالة أخرى ⇒ `INVALID_TRANSITION`، ومن غير توكن ⇒ `401`.
- بعد الإرسال: الحالة `PENDING` (ويعود لشاشة الانتظار نفسها)، وإشعار إلى `OFFICE_MANAGER`، ولا يُعدَّل أي حقل خارج بيانات الهوية — لا كلمة مرور ولا دور.

> تسجيل الخروج يتم في الواجهة بحذف التوكن، فلا endpoint له.

---

## 3. 👥 المستخدمون `/users` (إدارة)

**التنفيذ:** باك B2 · س1 · ويب W1 · س1 · موبايل —

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/users?role=&status=&q=` | الإدارة | قائمة المستخدمين مع بحث وفلترة |
| POST | `/users` | OWNER, OFFICE_MANAGER | إضافة مستخدم إداري أو ميداني جاهز |
| GET | `/users/:id` | الإدارة | تفاصيل مستخدم |
| PATCH | `/users/:id` | OWNER, OFFICE_MANAGER | تعديل بيانات |
| POST | `/users/:id/approve` | OFFICE_MANAGER | الموافقة على طلب تسجيل (USR-1) |
| POST | `/users/:id/reject` | OFFICE_MANAGER | رفض الطلب مع سبب (يظهر للتاجر في `rejectionReason`) |
| POST | `/users/:id/reset-password` | OFFICE_MANAGER | تعيين كلمة مرور جديدة بعد التحقق من الهوية، بسبب مكتوب (USR-5) |
| PATCH | `/users/:id/status` | OWNER, OFFICE_MANAGER | تجميد أو إلغاء تجميد `{ "status": "FROZEN", "reason": ".." }` (USR-3) |
| GET | `/users/:id/activity` | الإدارة | آخر عمليات المستخدم (من `audit`) |

لا يستطيع FINANCE_MANAGER اعتماد الحسابات. كل تغيير حالة يُسجَّل في `audit` بالقيمة السابقة واللاحقة.

**POST `/users/:id/reset-password`**
```json
// الطلب
{ "password": "******", "reason": "تحقق هاتفياً مع صاحب الحساب" }
// الاستجابة data
{ "userId": "..", "resetAt": "2026-11-10T09:00:00.000Z", "message": "أُعيد تعيين كلمة المرور" }
```
هذا هو **مسار الاستعادة الوحيد** في النسخة الأولى، لانعدام SMS: لا يوجد `POST /auth/forgot`. التحقق من الهوية يدوي مع المكتب، والسبب إجباري ويُسجَّل في `audit`، والتوكن القديم يُبطل فوراً. الأخطاء: `VALIDATION_ERROR`, `FORBIDDEN` (من غير OFFICE_MANAGER).

---

## 4. 🌾 المواد والأسعار

**التنفيذ:** باك B1 · س2 · ويب W1 · س2، وW2 قراءة السعر س2 · موبايل قراءة السعر س2

### المواد `/materials`
| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/materials?status=` | generic | المواد الفعّالة (عامة للمسجلين) |
| POST | `/materials` | OWNER | إضافة مادة `{ "name": "شعير", "unit": "TON" }` (MAT-1/3) |
| PATCH | `/materials/:id` | OWNER | تعديل الاسم أو الحالة |
| POST | `/materials/:id/grades` | OWNER | إضافة درجة `{ "name": "FIRST", "cleanliness": "CLEAN" }` (MAT-2) |
| PATCH | `/materials/:id/grades/:gradeId` | OWNER | تعديل درجة |

### الأسعار `/prices`
| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/prices?materialId=&gradeId=` | كل المسجلين | السعر المعتمد الحالي لكل مادة/درجة |
| GET | `/prices/history?materialId=&gradeId=&from=&to=` | الإدارة + الأطراف | سجل التغييرات (من، من كم إلى كم، متى) (PRC-2) |
| GET | `/prices/trend?materialId=&gradeId=` | الإدارة | اتجاه السعر عبر الزمن للوحة (PRC-4) |
| POST | `/prices` | OWNER فقط | اعتماد سعر `{ "materialId": "..", "gradeId": "..", "priceCents": 30000 }` (PRC-1) |

```json
// GET /prices  → data
[ { "materialId": "..", "materialName": "شعير", "grade": "FIRST",
    "priceCents": 30000, "currency": "USD", "unit": "TON",
    "approvedBy": "..", "approvedAt": "..", "validFrom": "2026-11-10T00:00:00.000Z", "validTo": null } ]
```
`priceCents` = 30000 يعني 300$ للطن. لا يُقبل تغيير السعر من غير OWNER ⇒ `FORBIDDEN`. السعر المعتمد لا يمسّ الصفقات الموجودة (PRC-3).

---

## 5. 🚚 الشحنات `/shipments` (SHP)

**التنفيذ:** باك B1 · س3 · ويب W1 · س3، وW2 قراءة س3 · موبايل س3

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/shipments` | الإدارة + الأطراف | قوائم حسب الحالة والدور (لكل طرف ما يخصه) |
| POST | `/shipments` | TRADER | تسجيل شحنة (SHP-1) — يُطلق التحقق الخارجي للسيارة |
| GET | `/shipments/:id` | المعنيون | تفاصيل الشحنة (مخفية الهوية للأطراف) |
| POST | `/shipments/:id/verify` | TRADER | إعادة إطلاق التحقق الخارجي بعد عودة الواجهة (VEH-2) |
| POST | `/shipments/:id/verify-override` | OFFICE_MANAGER | تجاوز فشل التحقق بسبب مكتوب (VEH-2) |
| POST | `/shipments/:id/review` | OFFICE_MANAGER | اعتماد أو رفض `{ "decision": "APPROVE" \| "REJECT", "reason": ".." }` (SHP-3) |
| POST | `/shipments/:id/list` | OFFICE_MANAGER | عرض الشحنة بالسعر المعتمد ⇒ `LISTED` |
| POST | `/shipments/:id/relist-request` | TRADER | طلب إعادة عرض شحنة منتهية (SHP-5) |
| POST | `/shipments/:id/relist` | OFFICE_MANAGER | موافقة إعادة العرض ⇒ `LISTED` + إعادة بدء الـ 72 ساعة (SHP-5) |
| POST | `/shipments/:id/withdraw` | TRADER | سحب الشحنة المعروضة ⇒ `CANCELLED` (SHP-5) |
| PATCH | `/shipments/:id` | TRADER + OFFICE_MANAGER | تعديل قبل الاعتماد فقط |
| POST | `/shipments/:id/cancel` | TRADER + OFFICE_MANAGER | إلغاء مع سبب |
| GET | `/shipments/expiring` | OFFICE_MANAGER | شحنات تقترب من انتهاء 72 ساعة |

**POST `/shipments`**
```json
// الطلب
{
  "materialId": "..", "gradeId": "..", "expectedWeightKg": 25000,
  "plateNumber": "123456", "driverName": "خليل", "driverPhone": "0933000000",
  "vehicleNumber": "دمشق 1234", "photoIds": [".."],
  "deliveryZone": "ريف دمشق - دوما", "deliveryAddress": "شارع .."
}
// الاستجابة data
{ "id": "..", "status": "REGISTERED",
  "verification": { "status": "PENDING", "checkedAt": null, "message": "جارٍ التحقق من السيارة" } }
```
- بيانات السائق تُسجَّل داخل الشحنة ولا حساب له (ن-2). الحمولة نموذجياً 20–30 طناً (SHP-4).
- `photoIds` من `POST /media`؛ الصور اختيارية.
- `deliveryZone/Address` يراها السائق/المجرشة للوصول فقط، دون اسم المشتري (ن-10).
- **التحقق الخارجي للسيارة** يُطلق فوراً؛ انظر القاعدة أدناه (VEH-1/2/3).

### التحقق الخارجي للسيارة (VEH)

النظام لا يصدّق ما كتبه التاجر: يمرّر رقم اللوحة إلى واجهة خارجية (adapter عبر `VehicleCheckPort`) لتأكيد أن السيارة موجودة فعلاً وأن بياناته تتطابق.

```ts
// port: src/features/shipment/application/ports/vehicle-check.port.ts
export interface VehicleCheckPort {
  check(input: { plateNumber: string; vehicleNumber?: string; driverPhone?: string }):
    Promise<{ status: 'VERIFIED' | 'MISMATCH' | 'NOT_FOUND' | 'UNAVAILABLE';
              message?: string; externalRef?: string }>;
}
```

| `VerificationStatus` | متى يظهر | أثره |
|---|---|---|
| `PENDING` | بعد الإرسال، قبل عودة الواجهة | الشحنة `REGISTERED`، لا عرض بعد |
| `VERIFIED` | الواجهة أكدت التطابق | يُسمح باعتماد المكتب ثم العرض |
| `MISMATCH` | اللوحة موجودة لكن البيانات لا تتطابق | تصل **موسومة** إلى `/admin/shipments`؛ يقرر المكتب بقراره المكتوب |
| `NOT_FOUND` | اللوحة غير موجودة في السجل | لا يُعرض، ويظهر العلل للتاجر فوراً |
| `UNAVAILABLE` | الواجهة معطّلة أو بطيئة | لا تُنشأ شحنة معروضة؛ حاول لاحقاً أو تجاوز المكتب |
| `OVERRIDE` | المكتب تجاوز بسبب مكتوب | يُعامل معاملة `VERIFIED`، والسبب في `audit` |
| `NOT_CHECKED` | لم يُطلب بعد | بيانات موروثة من استيراد قديم |

**قواعد إلزامية:**
1. `POST /shipments/:id/list` لا تنجح ما لم يكن `verification.status` ∈ {`VERIFIED`, `OVERRIDE`} ⇒ `VERIFICATION_REQUIRED`.
2. `UNAVAILABLE` ⇒ الاستجابة `503 VEHICLE_CHECK_UNAVAILABLE`. التاجر يحفظ مسودته ويُعيد المحاولة تلقائياً عند عودة الاتصال. **لا يُعطَّل حفظ المسودة أبداً بسبب الواجهة الخارجية.**
3. `MISMATCH` ⇒ `POST /shipments/:id/review` يرفض الـ `reason` الفارغ، ويُسجَّل القرار في `audit` (VEH-3).
4. `POST /shipments/:id/verify-override` (OFFICE_MANAGER) يفرض `reason` إجبارياً ويُسجَّل `before/after` في `audit`. هذا هو **الاستثناء الصريح الوحيد** الذي يسمح بالإعلان دون تحقق ناجح.
5. نجاح/فشل التحقق يُبلَّغ التاجر بإشعار، ونتيجة كل محاولة تُحفظ في `audit` (`externalRef` و`checkedAt`).

**GET `/shipments/:id`** (للأطراف — هوية مخفية)
```json
{ "data": { "id": "..", "status": "LISTED",
  "material": { "name": "شعير", "grade": "FIRST" },
  "expectedWeightKg": 25000, "priceCents": 30000,
  "traderLabel": "تاجر #A13", "deliveryZone": "ريف دمشق - دوما",
  "vehicle": { "plateNumber": "123456", "driverName": "خليل" },
  "verification": { "status": "VERIFIED", "checkedAt": "2026-11-10T06:10:00.000Z" } } }
```
> `traderLabel` معرّف وصفي لا اسم حقيقي. من يطلب الاسم الحقيقي من الإدارة يُسجَّل عبر `POST /admin/name-views`. حقل `verification` يظهر للإدارة والتاجر فقط، لا للمشتري.

### انتهاء العرض وإعادة عرضه (SHP-5)

عند انقضاء `shipmentExpiryHours` (72 ساعة) بلا حجز:
1. تنتقل الشحنة إلى `EXPIRED` ويُسجَّل الحدث `shipment.expired`.
2. يصل التاجر إشعار: «انتهت مدة عرض الشحنة».
3. التاجر يختار بضغطة واحدة: `POST /shipments/:id/relist-request` أو `POST /shipments/:id/withdraw`.
4. `relist-request` يُحوّل الحالة إلى `RELIST_REQUESTED` ويُشعر `OFFICE_MANAGER`؛ يُرفض بإعادة العرض مباشرة ⇒ `RELIST_APPROVAL_REQUIRED`.
5. `POST /shipments/:id/relist` (OFFICE_MANAGER) يعيد `LISTED` **ويعيد بدء الـ 72 ساعة** ويُسجَّل السبب.
6. `POST /shipments/:id/withdraw` (TRADER) يُنهي الشحنة `CANCELLED`. لا يُسحب ما تم حجزه.

### الحالات (SHP-2)
`REGISTERED` ← `APPROVED`/`REJECTED` ← `LISTED` ← `BOOKED` ← `LOADING` ← `IN_TRANSIT` ← `DELIVERED` ← `CLOSED`، مع `CANCELLED` و`IN_DISPUTE` و`EXPIRED` ← `RELIST_REQUESTED` ← `LISTED` كحالات استثناء. أي انتقال خارج هذه القائمة ⇒ `INVALID_TRANSITION`.

---

## 6. 🤝 الحجز والصفقة `/deals` (ORD)

**التنفيذ:** باك B1 · س4 · ويب W1 · س4، وW2 قراءة السوق س3 والصفقات س4 · موبايل السوق س3، والحجز والصفقات س4

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/market?materialId=&gradeId=&minWeightKg=&maxWeightKg=` | TRADER, CRUSHER, FARMER | الشحنات المعروضة فقط (ORD-1) |
| GET | `/market/:shipmentId` | المشتركون | تفاصيل الشحنة بلا هوية البائع |
| POST | `/deals/book` | CRUSHER, FARMER | حجز الشحنة: أول حجز يربح (ORD-2) |
| GET | `/deals` | المعنيون + الإدارة | قائمة الصفقات |
| GET | `/deals/:id` | طرفا الصفقة + الإدارة | تفاصيل الصفقة (سعر مثبّت) |
| POST | `/deals/:id/approve` | OFFICE_MANAGER | اعتماد الصفقة (ORD-3) |
| POST | `/deals/:id/cancel` | طرفا الصفقة + الإدارة | `{ "reason": "..", "confirm": false }` معاينة ثم تنفيذ (ORD-6) |
| GET | `/deals/:id/statement` | طرفا الصفقة + الإدارة | ملخص الكمية والسعر والعمولة والصافي |

**POST `/deals/book`**
```json
// الطلب
{ "shipmentId": "..", "paymentTerms": "CREDIT" }   // أو "CASH"
// الاستجابة data
{ "dealId": "..", "shipmentId": "..", "status": "PENDING_APPROVAL",
  "lockedPriceCents": 30000, "lockedWeightKg": 25000,
  "buyerLabel": "مجرشة #B7", "expiresAt": ".." }
```
- السعر يُثبَّت هنا ولا يتغيّر بعده (PRC-3)؛ الحجز كله أو لا شيء.
- `CREDIT` يتحقق من `checkCredit` (ORD-5)؛ التجاوز ⇒ `CREDIT_LIMIT_EXCEEDED`، والحساب المجمد ⇒ `CREDIT_ACCOUNT_FROZEN`.
- فارق الوزن لا يُحاسب هنا بل عند الاستلام (DLV-2).
- الأخطاء: `SHIPMENT_ALREADY_BOOKED`, `SHIPMENT_NOT_LISTED`, `SHIPMENT_EXPIRED`, `PRICE_NOT_APPROVED`.

**POST `/deals/:id/cancel`**
```json
// confirm=false (معاينة)
{ "data": { "allowed": true, "penaltyCents": 0, "requiresAdminApproval": false } }
// confirm=true بعد التحميل
{ "data": { "allowed": false, "error": "CANNOT_CANCEL_AFTER_LOADING" } }
```
قبل اعتماد الصفقة يلغي الطرفان بلا أثر؛ بعده تلزم موافقة الإدارة ويسجَّل السبب؛ بعد التحميل غرامة يحددها المالك وتُقيَّد في الدفتر (ORD-6).

> الإدارة وحدها ترى الاسمين، وكل مشاهدة تُسجَّل (ن-33). لا تُعرض هوية الطرف الآخر لأي طرف ميداني.

---

## 7. 📦 التسليم والاستلام `/delivery` (DLV)

**التنفيذ:** باك B1 · س5 · ويب W1 · س5، وW2 قراءة س5 · موبايل س5

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/delivery?status=&dealId=` | الإدارة + الأطراف | عمليات التسليم |
| POST | `/delivery/:dealId/load` | OFFICE_MANAGER | تسجيل التحميل: `{ "loadedWeightKg": 25200, "leftAt": ".." }` ⇒ `LOADING` ثم `IN_TRANSIT` |
| POST | `/delivery/:dealId/receive` | CRUSHER | وزن الاستلام `{ "receivedWeightKg": 25000, "notes": ".." }` (DLV-1) |
| POST | `/delivery/:dealId/confirm` | CRUSHER | تأكيد الاستلام (DLV-4/6) |
| POST | `/delivery/:dealId/confirm-on-behalf` | OFFICE_MANAGER | تأكيد نيابةً عن المجرشة `{ "reason": ".." }` (DLV-5) |
| GET | `/delivery/:dealId` | المعنيون | وزنان، تفاوت، حالة، موعد التأكيد التلقائي |
| GET | `/delivery/:dealId/preview?receivedWeightKg=` | CRUSHER | معاينة الفرق قبل الإرسال (DLV-7) |

**GET `/delivery/:dealId/preview?receivedWeightKg=24900`** — لا يكتب شيئاً، يعرض فقط:
```json
{ "data": { "dealId": "..", "expectedWeightKg": 25000, "loadedWeightKg": 25200,
  "receivedWeightKg": 24900, "differenceKg": -100, "toleranceKg": 126,
  "withinTolerance": true, "wouldOpenDispute": false,
  "estimatedHoldCents": 0, "accountingWeightKg": 24900 } }
```
> شاشة المراجعة إلزامية في الموبايل قبل `POST /delivery/:dealId/receive`: تُقارن الوزن المكتوب بالوزن المحجوز وتشير إلى الاحتمال. لا إرسال أعمى. بعد الإرسال لا يُلغى شيء؛ أي تصحيح بقيد جديد في الدفتر (LED-1).

```json
// GET /delivery/:dealId → data
{ "dealId": "..", "loadedWeightKg": 25200, "receivedWeightKg": 25000,
  "toleranceBps": 50, "differenceKg": -200, "withinTolerance": true,
  "status": "DELIVERED", "autoConfirmAt": "2026-11-12T05:00:00.000Z",
  "accountingWeightKg": 25000 }
```
- `toleranceBps: 50` = 0.5%. فوقه ⇒ `WEIGHT_MISMATCH` ويفتح نزاع تلقائياً (DLV-3، DSP-1) ويُحجز المبلغ المتنازع عليه فقط.
- عند التأكيد تُولَّد قيود الدفتر آلياً (DLV-6) وتُحتسب عمولة الوساطة (COM-2).
- التأكيد التلقائي بعد 48 ساعة ما لم يُفتح نزاع (DLV-4).

---

## 8. ⚖️ النزاعات `/disputes` (DSP)

**التنفيذ:** باك B1 · س6 · ويب W1 · س6، وW2 قراءة س6 · موبايل س6

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/disputes?status=` | الإدارة + الأطراف | النزاعات |
| POST | `/disputes` | CRUSHER | فتح نزاع يدوي `{ "dealId": "..", "description": "..", "evidenceIds": [".."] }` خلال 24 ساعة (DSP-1/2) |
| GET | `/disputes/:id` | المعنيون + الإدارة | تفاصيل مع الأدلة والمبالغ المحجوزة |
| POST | `/disputes/:id/review` | OFFICE_MANAGER | `{ "decision": "ACCEPT" \| "DEDUCT" \| "RETURN" \| "REJECT", "deductCents": 0, "note": ".." }` (DSP-3) |
| POST | `/disputes/:id/evidence` | طرفا النزاع | رفع دليل إضافي (عبر `media`) |
| POST | `/disputes/:id/reopen-window` | OWNER، أو OFFICE_MANAGER بموافقة المالك | إعادة فتح مهلة النزاع المنقضية (DSP-6) |

- يُحجز **المبلغ المتنازع عليه فقط** ويُحاسب الجزء غير المتنازع عليه عادياً (DSP-4).
- قرار النزاع يُنشئ **قيداً مصحِّحاً** في الدفتر ولا يعدّل قيداً سابقاً (DSP-5).
- مهلة 24 ساعة ⇒ `DISPUTE_WINDOW_CLOSED`؛ بلا أدلة ⇒ `EVIDENCE_REQUIRED`.

**POST `/disputes/:id/reopen-window`** — استثناء نادر لانسداد المهلة:
```json
// الطلب
{ "reason": "اكتشفت المجرشة الفرق يوماً متأخراً", "ownerApproved": true }
// الاستجابة data
{ "id": "..", "windowReopenedAt": "2026-11-12T10:00:00.000Z",
  "windowClosesAt": "2026-11-13T10:00:00.000Z", "status": "UNDER_REVIEW" }
```
- الصلاحية: `OWNER` مباشرة، أو `OFFICE_MANAGER` **بشرط** `ownerApproved: true` (موافقة المالك مسجَّلة في الطلب). غيابهما ⇒ `DISPUTE_REOPEN_NOT_ALLOWED`.
- `reason` إجباري ويُسجَّل في `audit` مع `before/after`، ويُشعر الطرفين.
- المهلة المعاد فتحها `disputeWindowHours` (24 ساعة) من لحظة الفتح.
- لا يُعاد فتح نزاع انتهت قراره ونُفِّذ قيده؛ الرفض ⇒ `INVALID_TRANSITION`.

---

## 9. 📒 دفتر الأستاذ `/ledger` (LED — للإدارة فقط)

**التنفيذ:** باك B2 · س4 · ويب W1 · س5، وW2 كشف الحساب س5 · موبايل —

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/ledger/accounts` | الإدارة | شجرة الحسابات (LED-3) |
| GET | `/ledger/entries?account=&reference=&from=&to=` | الإدارة | القيود (قراءة فقط) |
| GET | `/ledger/balance?account=&partyId=` | الإدارة | الرصيد = مجموع القيود (LED-1) |
| GET | `/ledger/statement?partyId=&from=&to=` | الإدارة + صاحب الحساب | كشف حساب الطرف (STL-4) |
| POST | `/ledger/reverse` | FINANCE_MANAGER | قيد عكسي `{ "entryId": "..", "reason": ".." }` — لا يُعدَّل الأصل |

```json
// GET /ledger/entries?reference=DEAL-123 → data
[ { "id": "..", "date": "2026-11-10T..", "debit": "CRUSHER_RECEIVABLE", "credit": "TRADER_PAYABLE",
    "amountCents": 735000, "reference": "DEAL-123", "createdBy": "..", "note": "تأكيد الاستلام" },
  { "id": "..", "debit": "TRADER_PAYABLE", "credit": "BROKERAGE_FEE",
    "amountCents": 15000, "reference": "DEAL-123", "note": "عمولة وساطة 2%" } ]
```
> مثال: 25 طن × 300$ = 7,500$ ⇒ `750000` سنت؛ عمولة 2% = 150$ ⇒ `15000` سنت؛ صافي التاجر `735000`.
> الدفتر للإضافة فقط: لا `PATCH` ولا `DELETE` على القيد. أي محاولة ⇒ `FORBIDDEN`.

---

## 10. 💵 الدفعات `/payments` (PAY — FINANCE_MANAGER)

**التنفيذ:** باك B2 · س5 · ويب W1 · س5 · موبايل —

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/payments?partyId=&status=` | الإدارة + صاحب الحساب | الدفعات المسجلة |
| POST | `/payments` | FINANCE_MANAGER | تسجيل دفعة يدوياً (PAY-1) |
| GET | `/payments/:id` | الإدارة + صاحب الحساب | تفاصيل مع المرفق |
| POST | `/payments/:id/confirm` | FINANCE_MANAGER | تأكيد الدفعة وتحديث الرصيد |
| POST | `/payments/:id/result` | FINANCE_MANAGER | تسجيل نتيجة الدفع الإلكتروني (PAY-4) |
| GET | `/payments/suspense` | FINANCE_MANAGER | الدفعات المجهولة في الحساب المعلّق |

**POST `/payments`**
```json
{
  "partyId": "..", "amountCents": 750000, "paidAt": "2026-11-10T..",
  "method": "TRANSFER", "reference": "TRX-99881", "attachmentId": "..",
  "exchangeRateToUsd": null, "note": "حوالة المجرشة"
}
// الاستجابة data
{ "id": "..", "recordStatus": "PENDING", "amountCents": 750000, "reference": "TRX-99881" }
```
- ناقص ⇒ المستحق `PARTIALLY_PAID` ويبقى الباقي؛ زائد ⇒ رصيد دائن للدافع؛ مرجع مكرر ⇒ `DUPLICATE_PAYMENT_REFERENCE`؛ بلا مستحق ⇒ `UNKNOWN` مع تنبيه (PAY-2).
- إن دُفع بالليرة يُرسَل `exchangeRateToUsd` مع الدفعة ويُخزَّن (ن-26). لا بوابة دفع في النسخة الأولى.
- كل دفعة تُنشئ قيداً في الدفتر بعد التأكيد فقط.

**POST `/payments/:id/result`** — يحل محل انتظار نتيجة الدفع الإلكتروني:
```json
// الطلب
{ "status": "CONFIRMED", "resultRef": "GW-55219" }
// أو { "status": "FAILED", "failureCode": "INSUFFICIENT_FUNDS" }
```
| `PaymentRecordStatus` | المعنى | الأثر |
|---|---|---|
| `PENDING` | حُجز المبلغ ولم تصل النتيجة | تبقى الدفعة «معتمدة» في الانتظار؛ لا قيد في الدفتر، ولا إشعار تأكيد |
| `CONFIRMED` | وصلت النتيجة ناجحة | يُنشئ القيد ويُحدّث الرصيد ويُشعر الطرفين |
| `FAILED` | فشلت العملية | لا قيد، تُعاد إلى `UNPAID` مع السبب، ويُشعر المدير المالي |
| `UNKNOWN` | لا يُعرف صاحبها | تدخل الحساب المعلّق و`GET /payments/suspense` |

> **قاعدة التكرار:** النتيجة تُطابَق بـ`reference`. محاولة تسجيل نتيجتين لمرجع واحد ⇒ `409 DUPLICATE_PAYMENT_RESULT`، والثانية تُرفض أصلاً. `POST /payments/:id/confirm` مخصّص للدفع اليدوي فقط؛ لا يُستعمل للنتيجة الإلكترونية.

---

## 11. 💰 العمولات `/commissions` (COM)

**التنفيذ:** باك B2 · س5 · ويب W1 · س5 · موبايل —

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/commissions?type=&from=&to=` | الإدارة | سجل العمولات المحتسبة |
| GET | `/commissions/rates` | الإدارة + الأطراف | النسب الحالية |
| PATCH | `/commissions/rates` | OWNER | `{ "brokerageBps": 200, "consignmentBps": 700, "collectorBps": 100, "validFrom": "2026-11-10T00:00:00.000Z" }` (COM-1) |
| GET | `/commissions/rates/history` | الإدارة | سجل تغيير النسب (COM-3) |

- `brokerage` على التاجر عند تأكيد الاستلام، `consignment` على الفلاح عند البيع الفعلي، `collector` عند تحصيل الدين وتأكيد المالية (COM-2).
- كل تغيير يُسجَّل ولا يسري على الصفقات القائمة (COM-3). الاحتساب يُقيَّد في الدفتر تلقائياً.

---

## 12. 🗓️ التسوية `/settlements` (STL)

**التنفيذ:** باك B2 · س6 · ويب W1 · س6، وW2 حساب الاستلام س6 · موبايل —

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/settlements?status=&dueDate=` | الإدارة | جدول التسويات |
| GET | `/settlements/dues` | FINANCE_MANAGER, OWNER | المستحقات لكل طرف (تجار، حالبون، فلاحون) (STL-3) |
| GET | `/settlements/:id` | الإدارة + الأطراف | تفاصيل التسوية والكشوفات |
| POST | `/settlements/:id/execute` | FINANCE_MANAGER | تنفيذ التسوية وتسجيل الدفع في الدفتر (STL-3) |
| POST | `/settlements/:id/approve` | OWNER | موافقة على المبالغ فوق السقف (STL-3) |
| GET | `/settlements/:id/statements` | الإدارة + الأطراف | كشف حساب لكل طرف (STL-4) |
| POST | `/me/payout-account` | الأطراف | تغيير حساب الاستلام `{ "account": "..", "password": "******" }` (STL-5) |

- لا يُصرف مستحق التاجر قبل تسجيل دفعة المجرشة، إلا إن كانت معتمدة بالائتمان وضمن سقفها (STL-2).
- تغيير الحساب يتطلب كلمة مرور ⇒ `PASSWORD_RECHECK_REQUIRED` ويجمّد الصرف 24 ساعة ⇒ `PAYOUT_CHANGE_FROZEN`.
- تسوية يوم العطلة تُرحَّل لأول يوم عمل (STL-6).

**تجميد الصرف لا يضيّع المستحق (STL-7):**
إذا صدر `POST /settlements/:id/execute` أثناء نافذة `payoutFreezeHours` (24 ساعة)، لا تُلغى التسوية ولا يُحذف المبلغ:
1. تنتقل إلى `DEFERRED` مع `deferredReason` و`deferredUntil` (نهاية التجميد).
2. يبقى المبلغ **محجوزاً في رصيده** ولا يُصرف ولا يُقايض.
3. يصله إشعار بالسبب صراحة: «صرف مستحقك مؤجل حتى انتهاء تجميد تغيير الحساب».
4. عند انقضاء التجميد تعود إلى `SCHEDULED` وتُنفَّذ في أول موعد تسوية (`settlementWeekdays`).
5. أي محاولة تنفيذ أثناء `DEFERRED` ⇒ `PAYOUT_CHANGE_FROZEN`، ولا يُنشأ قيد.

---

## 13. 🧑‍🌾 الفلاحون والكفالات والائتمان (FRM / GUA / CRD)

**التنفيذ:** باك B2 · س2 (الائتمان) وس3 (الفلاح والكفالات) وس7 (التحصيل والاستدعاء) · ويب W1 · س2 (الائتمان) وس7 (الكفالات)، وW2 قراءة س7 · موبايل س7

### الفلاح `/farmers`
| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/farmers` | الإدارة + COLLECTOR | الفلاحون |
| POST | `/farmers` | OFFICE_MANAGER | إضافة فلاح وربطه بحالب `{ "userId": "..", "collectorId": ".." }` (FRM-2) |
| GET | `/farmers/me/account` | FARMER | حساب الفلاح الحالي (يُحل server-side من التوكن، دون farmerId) |
| GET | `/farmers/:id/account` | الإدارة + الفلاح + الحالب | الحساب المالي والدين، **مع إمكانية الرصيد السالب** (FRM-1) |
| POST | `/farmers/feed-requests` | FARMER | طلب أعلف `{ "materialId": "..", "gradeId": "..", "weightKg": 500 }` (FRM-1) |
| GET | `/farmers/aggregated-orders` | OFFICE_MANAGER, COLLECTOR | طلبات مجمعة حتى تكتمل شاحنة (FRM-3) |

**GET `/farmers/:id/account`**
```json
{ "data": { "farmerId": "..", "farmerName": "..", "collectorLabel": "حالب #C4",
  "debtCents": 120000, "guaranteeCapCents": 5000000, "guaranteeRemainingCents": 4880000,
  "balanceCents": -45000, "balanceNegative": true,
  "creditAllowed": true, "consignmentCount": 3 } }
```
- **`balanceCents` قد يكون سالباً** (الدفتر يسمح برصيد مدين). لا يُصفَّر ولا يُقص.
- يظهر السالب **للفلاح ووكفيله (الحالب) والإدارة** — لا يُخفى عن أحد من الثلاثة، ويُعلَّم بـ`balanceNegative: true` لعرضه بالأحمر.
- بعد خصم 7% عمولة الأمانة ثم مقاصّة دين الفلاح، يُسدَّد ما يكفي ويبقى الباقي على حسابه؛ الفارق يُقيَّد في `FARMER_BALANCE` ويُقابَض من كفيله عند التحصيل (CON-4، GUA-3).

### الكفالات `/guarantees`
| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/guarantees` | الإدارة + COLLECTOR | عقود الكفالة |
| POST | `/guarantees` | OFFICE_MANAGER | إنشاء عقد `{ "collectorId": "..", "capCents": 5000000 }` ⇒ `DRAFT` (GUA-1) |
| POST | `/guarantees/:id/sign` | COLLECTOR | توقيع العقد `{ "password": "******" }` ⇒ `ACTIVE` (GUA-1) |
| GET | `/guarantees/:id` | المعنيون | السقف والمتبقي والفلاحون المرتبطون |
| POST | `/guarantees/:id/collect` | COLLECTOR | تحصيل دين فلاح `{ "farmerId": "..", "amountCents": "..", "proofId": ".." }` (GUA-3) |
| POST | `/guarantees/:id/call` | FINANCE_MANAGER | تفعيل الكفالة عند عجز الفلاح ضمن السقف (GUA-4) |

الطلب الذي يتجاوز الفرق المتبقي من سقف الكفالة ⇒ `GUARANTEE_CAP_EXCEEDED`؛ بلا كفيل ⇒ `NO_ACTIVE_GUARANTEE`.

### الائتمان `/credit`
| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/credit` | الإدارة | سقوف المجرشات وحالاتها |
| PATCH | `/credit/:crusherId` | OWNER | `{ "limitCents": 10000000 }` (CRD-1) |
| GET | `/credit/:crusherId` | الإدارة + المجرشة | `{limitCents, usedCents, remainingCents, exposureCents, exposureCapCents, status}` |
| POST | `/credit/:crusherId/freeze` | OWNER, FINANCE_MANAGER | تجميد الحساب المتأخر (CRD-2) |

حالة `WARNING` (إشارة حمراء) ثم `FROZEN` تلقائياً بعد المدة المضبوطة.

---

## 14. 🧺 البيع بالأمانة `/consignments` (CON)

**التنفيذ:** باك B1 + B2 · س7 · ويب W1 · س7، وW2 قراءة س7 · موبايل س7

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/consignments` | الإدارة + FARMER | عمليات الأمانة |
| POST | `/consignments` | FARMER | تسليم محصول `{ "materialId": "..", "gradeId": "..", "weightKg": 20000, "dropPointId": ".." }` ⇒ `RECEIVED` (CON-1) |
| POST | `/consignments/:id/list` | OFFICE_MANAGER | عرضه للبيع بدورة الشحنات نفسها ⇒ `LISTED` (CON-2) |
| GET | `/consignments/:id` | المعنيون | الحالة والوزن والسعر |
| POST | `/consignments/:id/settle` | FINANCE_MANAGER | بعد البيع وتأكيد الدفع: خصم العمولة، مقاصّة دين الفلاح، صرف الباقي (CON-3/4) |

- لا سلفة عند التسليم ⇒ `NO_ADVANCE_ALLOWED` (CON-5). الصافي يُقاصّ أولاً بدين الفلاح للمركز (CON-4).

---

## 15. 🔔 الإشعارات `/notifications` (NTF)

**التنفيذ:** باك B2 · س2 (التغطية الكاملة س8) · ويب W2 · س2 · موبايل س2

| Method | Path | الوصف |
|---|---|---|
| GET | `/notifications?unread=true` | إشعاراتي |
| PATCH | `/notifications/:id/read` | قراءة إشعار |
| PATCH | `/notifications/read-all` | قراءة الكل |

```json
{ "id": "..", "type": "DEAL_APPROVED", "title": "تم اعتماد الصفقة",
  "message": "رقم الصفقة DEAL-123", "isRead": false, "createdAt": ".." }
```
الأحداث المُغطّاة:
`USER_APPROVED` · `USER_REJECTED` · `USER_FROZEN` · `PASSWORD_RESET` ·
`SHIPMENT_REVIEWED` · `SHIPMENT_LISTED` · `SHIPMENT_EXPIRED` (انتهى 72 ساعة) · `SHIPMENT_RELISTED` ·
`VEHICLE_VERIFIED` · `VEHICLE_MISMATCH` · `VEHICLE_CHECK_FAILED` ·
`DEAL_BOOKED` · `DEAL_APPROVED` · `DEAL_CANCELLED` ·
`LOADING_RECORDED` · `ARRIVED` · `CONFIRMATION_DUE` · `AUTO_CONFIRMED` ·
`DISPUTE_OPENED` · `DISPUTE_DECIDED` · `DISPUTE_WINDOW_REOPENED` ·
`PAYMENT_RECORDED` · `PAYMENT_RESULT_CONFIRMED` · `PAYMENT_RESULT_FAILED` ·
`SETTLEMENT_DUE` · `SETTLEMENT_EXECUTED` · `SETTLEMENT_DEFERRED` (سبب التجميد) ·
`CREDIT_FROZEN` · `GUARANTEE_SIGNED` · `DEBT_COLLECTED` · `FARMER_BALANCE_NEGATIVE`.

الإشعارات **جهازية داخلية فقط** في النسخة الأولى (صندوق داخل التطبيق والبوابة). لا SMS ولا واتساب. الرسائل النصية مؤجلة لإصدار لاحق (بند الأولويات: لاحقاً).

---

## 16. 📊 التقارير والسجل وأسماء الأطراف (RPT / AUD)

**التنفيذ:** باك B2 · س8 (سجل التدقيق س1) · ويب W1 · س8 (مشاهدة الأسماء س3) · موبايل —

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/reports/dashboard` | الإدارة | RPT-1: شحنات بالانتظار، صفقات مفتوحة، أرصدة، ديون متأخرة، دفعات بانتظار التسجيل، موعد التسوية، اتجاه الأسعار |
| GET | `/reports/:name?from=&to=&groupBy=` | الإدارة | `statements` `aging` `commissions` `shipments` `price-history` `settlement-summary` (RPT-2) |
| GET | `/reports/:name/export?format=csv` | الإدارة | تصدير بصيغة جدول بيانات (RPT-3) |
| GET | `/audit-logs?userId=&entityType=&from=&to=` | الإدارة فقط | سجل العمليات بـ`before/after` (AUD-1/2) |
| POST | `/admin/name-views` | الإدارة فقط | تسجيل مشاهدة هوية طرف `{ "partyId": "..", "reason": ".." }` (ن-33) |

```json
// GET /reports/dashboard → data
{ "pendingShipments": 12, "openDeals": 7, "totalBalancesCents": 185000000,
  "overdueDebtsCents": 4200000, "paymentsToRecord": 3,
  "nextSettlementAt": "2026-11-26T08:00:00.000Z", "priceTrend": [ .. ] }
```

---

## 17. 🖼️ الوسائط `/media` والصحة

**التنفيذ:** باك B1 · س3 (`/health` س1) · ويب — · موبايل س3

| Method | Path | الدور | الوصف |
|---|---|---|---|
| POST | `/media` | المسجلون | رفع صورة (شحنة أو دليل نزاع أو إثبات تحويل) ⇒ `{ "id": "..", "url": ".." }` |
| GET | `/media/:id` | المعنيون | رابط الصورة |
| GET | `/health` | عام | `{ "status": "ok" }` |
| GET | `/health/ready` | عام | `{ "status": "ok", "database": "up" }` |

---

## 18. ⚙️ الإعدادات `/settings` (كتابة: OWNER فقط)

**التنفيذ:** باك B1 · س1 وس2 · ويب W1 · س2 · موبايل —

تُخزَّن القيم في جدول `Policy` بصيغة `key, valueJson, validFrom, validTo`. الكتابة تنشئ نسخة جديدة ولا تُعدّل نسخة قائمة، فيبقى سؤال الماضي صحيحاً.

| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/settings/policies` | الكل | قائمة السياسات، قابلة للتصفية حسب `key` و`at` (الافتراضي: الآن) ⇒ `{ key, valueJson, validFrom, validTo }[]` |
| POST | `/settings/policies` | OWNER | إضافة قيمة نافذة `{ key, valueJson, validFrom, validTo }`؛ يُغلق `validTo` للنسخة السابقة |

> القيم الافتراضية تُزرع من `constants.ts` في `prisma/seed.ts` (B1، السبرنت 2). الواجهة تعرض `validFrom/validTo` ولا تكتب سعراً أو عمولة محسوبة محلياً.

---

## 19. 🛡️ مصفوفة الصلاحيات المختصرة

| المجموعة | عام | OWNER | OFFICE | FINANCE | TRADER | CRUSHER | FARMER | COLLECTOR |
|---|---|---|---|---|---|---|---|---|
| auth/me | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| users (اعتماد/تجميد) | | ✓ | ✓ | | | | | |
| materials + prices (كتابة) | | ✓ | | | | | | |
| prices (قراءة) | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| shipments (تسجيل) | | | | | ✓ | | | |
| shipments (اعتماد/عرض/إعادة عرض) | | | ✓ | | | | | |
| shipments (طلب إعادة عرض/سحب) | | | | | ✓ | | | |
| shipments (تجاوز التحقق) | | | ✓ | | | | | |
| shipments (إعادة التحقق) | | | | | ✓ | | | |
| market (حجز) | | | | | ✓ | ✓ | ✓* | |
| deals (اعتماد) | | | ✓ | | | | | |
| deals (إلغاء) | | | ✓ | | ✓** | ✓** | | |
| delivery (وزن/تأكيد) | | | ✓*** | | | ✓ | | |
| delivery (معاينة الوزن) | | | | | | ✓ | | |
| disputes (قرار) | | | ✓ | | | | | |
| disputes (إعادة فتح المهلة) | | ✓**** | ✓**** | | | | | |
| users (إعادة تعيين كلمة المرور) | | | ✓ | | | | | |
| payments (نتيجة الدفع) | | | | ✓ | | | | | |
| ledger (قراءة) | | ✓ | ✓ | ✓ | حسابه | حسابه | حسابه | حسابه |
| payments (تسجيل) | | | | ✓ | | | | |
| commissions/rates (كتابة) | | ✓ | | | | | | |
| settings/policies (كتابة) | | ✓ | | | | | | |
| settings/policies (قراءة) | | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| settlements (تنفيذ) | | ✓***** | | ✓ | | | | |
| guarantees (توقيع/تحصيل) | | | ✓ | | | | | ✓ |
| reports + audit | | ✓ | ✓ | ✓ | | | | |

\* الفلاح يشتري عبر الطلب المجمَّع (FRM-1/3) لا بحجز شحنة مباشر.
\*\* قبل اعتماد الصفقة فقط؛ بعده بموافقة الإدارة (ORD-6).
\*\*\* نيابةً عن المجرشة بسبب مكتوب (DLV-5).
\*\*\*\* OWNER مباشرة، أو OFFICE_MANAGER بموافقة المالك مسجَّلة + سبب في `audit` (DSP-6).
\*\*\*\*\* فوق سقف يحدّده (STL-3).


---

## 20. 📦 امتدادات منفذة ومعتمدة (OpenAPI)

> هذه المسارات منفذة في الباك ومعتمدة في `apps/backend/contracts/openapi.yaml` وبوابة العقد. تُدرج هنا لإغلاق انحراف `ENDPOINTS.md` حتى تُدمج تفصيلياً في الأقسام الرئيسية.

### المستثمرون `/investors` (INV)
| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/investors` | OWNER, OFFICE_MANAGER, FINANCE_MANAGER | قائمة المستثمرين، تصفية `?status=` |
| GET | `/investors/me` | INVESTOR | ملف المستثمر الحالي |
| GET | `/investors/me/deals` | INVESTOR | صفقات المستثمر الحالي |
| GET | `/investors/me/profits` | INVESTOR | أرباح المستثمر |
| GET | `/investors/profit-runs` | OWNER, OFFICE_MANAGER, FINANCE_MANAGER | دورات احتساب الأرباح |
| POST | `/investors/profit-runs` | OWNER, FINANCE_MANAGER | إنشاء دورة أرباح شهرية `{ "monthKey": "YYYY-MM" }` (Idempotency-Key مدعوم) |
| GET | `/investors/profit-runs/:id` | OWNER, OFFICE_MANAGER, FINANCE_MANAGER | تفاصيل دورة أرباح |
| POST | `/investors/profit-runs/:id/approve` | FINANCE_MANAGER | اعتماد/صرف دورة أرباح (Idempotency-Key مدعوم) |
| GET | `/investors/:id` | OWNER, OFFICE_MANAGER, FINANCE_MANAGER | تفاصيل مستثمر |
| POST | `/investors/:id/approve` | OFFICE_MANAGER | اعتماد مستثمر (Idempotency-Key مدعوم) |
| POST | `/investors/:id/reject` | OFFICE_MANAGER | رفض مستثمر `{ "reason": "..." }` (Idempotency-Key مدعوم) |
| POST | `/investors/:id/post-capital` | FINANCE_MANAGER | ترحيل رأس مال للدفتر (Idempotency-Key مدعوم) |

### الفواتير `/invoices`
| Method | Path | الدور | الوصف |
|---|---|---|---|
| GET | `/invoices?partyId=&status=&page=&limit=` | الإدارة + FARMER/TRADER/INVESTOR/CRUSHER (party-scope) | قائمة الفواتير |
| GET | `/invoices/:id` | الإدارة + الأطراف المعنية (party-scope) | تفاصيل فاتورة |

### الدفع الإلكتروني `/payments/checkout`
| Method | Path | الدور | الوصف |
|---|---|---|---|
| POST | `/payments/checkout` | FARMER, TRADER, INVESTOR, CRUSHER | إنشاء جلسة Stripe Checkout لشحنة `{ "shipmentId": "..." }` (يتطلب `Idempotency-Key`) |
| GET | `/payments/checkout/:id` | المشتري + OWNER, OFFICE_MANAGER, FINANCE_MANAGER | حالة جلسة checkout |
| POST | `/payments/checkout/webhook` | عام (Stripe signature) | Webhook موقّع من Stripe؛ التكرار يُعالج بدلالة حدث/حالة الدفع، وليس بترويسة Idempotency-Key |

---

## ⚖️ Notes for Developers

- المال بالسنت وعدد صحيح، والوزن بالكيلوغرام، والنسب بنقطة أساس، ولا فاصلة عائمة في أي مكان.
- كل خطأ يصل بشكل `{ success:false, error:{ code, message, details } }`، والتصرف في الواجهة يكون حسب `error.code`.
- الإشعارات داخلية فقط في النسخة الأولى (لا SMS ولا واتساب).
- الصلاحيات الحقيقية على الخادم، وإخفاء الأزرار في الواجهة للراحة فقط.

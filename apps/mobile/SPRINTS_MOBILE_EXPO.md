# سبرنتات الموبايل: Expo

**المطوّر:** Dev M (شخص واحد لكل التنفيذ الميداني: تاجر، مجرشة، فلاح، حالب)
**المدة:** 10 سبرنتات × 5 أيام عمل (الأحد إلى الخميس): أربعة أيام كتابة كود (الأحد إلى الأربعاء) ويوم الخميس للتكامل والمراجعة والإصلاح فقط
**المراجع المشتركة:** `ENDPOINTS.md` (العقد) و`ARCHITECTURE.md` (الطبقات) وهذا الملف

---

## الحرية والالتزام

**لك حرية في:** التفاصيل الداخلية للشاشات والمكوّنات (بنية الحالة، تسمية المتغيرات، أدوات الاختبار المساعدة) ما دامت قواعد الطبقات في `ARCHITECTURE.md` محترمة.

**ملتزم حرفياً بـ:**
- مسارات الـ endpoints وأشكال الطلب والاستجابة وأكواد الأخطاء كما في `ENDPOINTS.md`.
- **أسماء الشاشات والملفات** في الجدول أدناه، لأنها المتفق عليها وتُستخدم في الاختبار.
- الثوابت المعتمدة، وقائمة `MUTATIONS` وقائمة `DESTRUCTIVE`.
- **هذا التطبيق هو التنفيذ الميداني الوحيد:** لا شاشات إدارة، ولا حساب سائق، ولا `/portal/payout-account` هنا (الويب `(portal)` قراءة فقط).
- كل القرارات متخذة، فلا تنتظر موافقة ولا تغيّر اسماً في العقد.

---

## ملاحظة صريحة عن الحمل

- مطوّر واحد على التنفيذ الميداني كله، لذلك **ابنِ المكوّنات المشتركة والمسودات والطابور مرة واحدة** (السبرنتان 2 و8) وأعد استخدامها في كل الأدوار.
- **الخميس بلا تذاكر جديدة:** تكامل ومراجعة من مطوّر الويب أو الباك وإصلاح فقط.
- كل تذكرة تُجرَّب على **جهاز حقيقي** قبل إغلاقها.
- السبرنت 8 (الطابور دون اتصال) والسبرنت 9 (الأجهزة) أقل في الميزات الجديدة، وفيهما مساحة لما يُرحَّل.

---

**الأعمدة:** 🚫 **لا تقترب من** = أشياء خارج نطاق التذكرة. 🔒 **لا تغيّر** = أشياء ثابتة بالعقد.
داخل خانة المهمة: 📁 الملفات التي تنشئها أو تعدّلها، 🧪 الاختبار المطلوب لإغلاق التذكرة.
تذكرة بلا 📁 ("إصلاح ما رُحِّل") هي وقت المرونة لما لم يكتمل، وليست مهمة جديدة.

---

## 📌 الثوابت المعتمدة (انسخها كما هي)

`apps/mobile/src/shared/config/constants.ts`
```ts
export const FIELD_ROLES = ['TRADER','CRUSHER','FARMER','MILK_COLLECTOR'] as const;

export const STORAGE = {
  tokenKey:'feed.auth.token',
  draftPrefix:'feed.draft.',
  queueKey:'feed.queue.v1',
} as const;

export const MEDIA = { maxPhotos:3, quality:0.7 } as const;

export const MUTATIONS = [
  'POST /auth/resubmit',
  'POST /shipments', 'POST /shipments/:id/verify',
  'POST /shipments/:id/relist-request', 'POST /shipments/:id/withdraw',
  'POST /deals/book', 'POST /delivery/:dealId/receive',
  'POST /delivery/:dealId/confirm', 'POST /disputes', 'POST /disputes/:id/evidence',
  'POST /consignments', 'POST /guarantees/:id/sign', 'POST /guarantees/:id/collect',
  'POST /farmers/feed-requests',
] as const;

// معاينة الوزن قبل الإرسال — GET فقط: لا تدخل الطابور ولا تحتاج Idempotency-Key ولا تكتب شيئاً
export const PREVIEW = 'GET /delivery/:dealId/preview' as const;

// لا تُعاد هذه تلقائياً بعد انقطاع الشبكة؛ تحتاج ضغطة مستخدم صريحة بعد عودة الاتصال.
export const DESTRUCTIVE = ['POST /delivery/:dealId/confirm'] as const;

export const ERROR_MESSAGES: Record<string,string> = {
  ACCOUNT_PENDING:'طلبك بانتظار موافقة مدير المكتب',
  ACCOUNT_FROZEN:'حسابك مجمَّد، يرجى التواصل مع الإدارة',
  SHIPMENT_ALREADY_BOOKED:'الشحنة محجوزة لطرف آخر',
  SHIPMENT_NOT_LISTED:'الشحنة ليست معروضة للحجز',
  SHIPMENT_EXPIRED:'انتهت مدة عرض الشحنة',
  VEHICLE_CHECK_UNAVAILABLE:'تعذّر التحقق من السيارة؛ حاول مجدداً لاحقاً',
  VEHICLE_MISMATCH:'بيانات السيارة لا تتطابق مع سجل التحقق',
  RELIST_APPROVAL_REQUIRED:'إعادة العرض تنتظر موافقة مدير المكتب',
  INVALID_TRANSITION:'هذه الحالة غير مسموحة في هذا التوقيت',
  PRICE_NOT_APPROVED:'لا يوجد سعر معتمد لهذه المادة',
  CREDIT_LIMIT_EXCEEDED:'الشراء بالأجل يتجاوز السقف المسموح',
  CREDIT_ACCOUNT_FROZEN:'حساب الائتمان مجمد',
  GUARANTEE_CAP_EXCEEDED:'الطلب يتجاوز الفرق المتبقي من سقف الكفالة',
  NO_ACTIVE_GUARANTEE:'لا يوجد كفيل نافذ لهذا الفلاح',
  APPROVAL_REQUIRED:'لا تحميل قبل اعتماد الصفقة',
  WEIGHT_MISMATCH:'فارق الوزن فوق التفاوت المسموح، فُتح نزاع تلقائياً',
  DISPUTE_WINDOW_CLOSED:'انقضت مهلة فتح النزاع 24 ساعة',
  EVIDENCE_REQUIRED:'النزاع يحتاج صوراً أو وزناً كدليل',
  PASSWORD_RECHECK_REQUIRED:'يلزم إدخال كلمة المرور مجدداً',
  NO_ADVANCE_ALLOWED:'لا سلفة عند تسليم المحصول بالأمانة',
  NAME_VIEW_NOT_ALLOWED:'الاطلاع على هوية الأطراف مقتصر على الإدارة',
} as const;

// حالات التحقق الخارجي للسيارة (VEH) — العارض يلوّنها فقط، لا يحسب شيئاً
export const VERIFICATION_STATUS: Record<string,{label:string,tone:'ok'|'warn'|'bad'|'muted'}> = {
  NOT_CHECKED:{label:'لم يُفحص',tone:'muted'},
  PENDING:{label:'جارٍ التحقق',tone:'muted'},
  VERIFIED:{label:'مطابق',tone:'ok'},
  MISMATCH:{label:'غير مطابق',tone:'bad'},
  NOT_FOUND:{label:'اللوحة غير موجودة',tone:'bad'},
  UNAVAILABLE:{label:'تعذّر التحقق',tone:'warn'},
  OVERRIDE:{label:'تجاوز الإدارة',tone:'warn'},
};

export const POLICY_VIEW = {
  toleranceBps:50, autoConfirmHours:48, disputeWindowHours:24,
  shipmentExpiryHours:72, payoutFreezeHours:24,
} as const;
```

---

## 📏 قواعد كتابة إلزامية في كل تذكرة

1. التوكن في `expo-secure-store` فقط عبر `shared/storage/secure-store.ts`. **لا يُخزَّن في AsyncStorage أبداً**، وكلمة المرور تُمرَّر في الذاكرة لاستدعاء `POST /auth/recheck-password` ثم تُفرَّغ.
2. كل عملية من `MUTATIONS` تمرّ عبر `shared/lib/idempotency.ts`: `Idempotency-Key` (UUID v4) يُولَّد مرة ويُحفظ مع المسودة، ويُعاد إرساله عند إعادة المحاولة.
3. الصور تُلتقط بـ `expo-image-picker`، وتُرفع فوراً عبر `POST /media`، ويُخزَّن `id` الناتج في `photoIds`/`evidenceIds`. **لا base64 في حالة النموذج ولا في المسودة.**
4. المسودات في `AsyncStorage` بمفتاح `${STORAGE.draftPrefix}${formId}`، ومُتحقَّق منها بـ zod قبل الإرسال. نموذج ناقص لا يُرسل.
5. قائمة الانتظار `feed.queue.v1` تُعاد تشغيلها عند حدث `NetInfo` online للعمليات غير الهدّامة فقط. `DESTRUCTIVE` تتطلب ضغطة مستخدم جديدة دائماً.
6. `src/generated/**` من `pnpm generate-clients` — لا يُعدَّل يدوياً. كل استدعاء يمرّ عبر `http-client.ts` (Bearer + `X-Request-Id` + ترجمة `error.code`).
7. كل شاشة: تحميل، خطأ، لا بيانات + `refreshControl`. لا استثناءات. `formatMoney(cents)` و`formatWeight(kg)` هما العارضان الوحيدان؛ لا حساب عمولة ولا رصيد في التطبيق.
8. حقول الهوية مخفية: `traderLabel` الوصفي فقط، ومنطقة التسليم للوصول دون اسم المشتري.

---

## 🧭 أسماء الشاشات والملفات الملتزم بها

كل المسارات تحت `apps/mobile/src/app/`.

| المسار | الشاشة | الدور | السبرنت |
|---|---|---|---|
| `(auth)/login.tsx` | `Login` | عام | 1 |
| `(auth)/register-request.tsx` | `RegisterRequest` | عام | 1 |
| `pending-approval.tsx` · `frozen.tsx` · `rejected.tsx` | `PendingApproval` · `Frozen` · `Rejected` | عام | 1 |
| `(common)/_layout.tsx` | `CommonStack` | الكل | 2 |
| `(common)/home.tsx` · `notifications.tsx` · `profile.tsx` | `Home` · `Notifications` · `Profile` | الكل | 1 ثم 2 |
| `(field)/_layout.tsx` | `FieldStack` (TRADER + CRUSHER) | مشترٍ | 2 |
| `(field)/market.tsx` · `book-shipment.tsx` | `MarketList` · `BookShipment` | مشترٍ | 3 ثم 4 |
| `(field)/deals.tsx` · `deal-detail.tsx` | `DealList` · `DealDetails` | مشترٍ | 4 |
| `(field)/dispute-new.tsx` | `DisputeNew` | مشترٍ | 6 |
| `(trader)/_layout.tsx` | `TraderStack` | تاجر | 2 |
| `(trader)/shipments.tsx` · `shipment-form.tsx` · `shipment-detail.tsx` | `ShipmentList` · `ShipmentForm` · `ShipmentDetail` | تاجر | 3 |
| `(crusher)/_layout.tsx` | `CrusherStack` | مجرشة | 2 |
| `(crusher)/delivery-receive.tsx` | `DeliveryReceive` | مجرشة | 5 |
| `(farmer)/_layout.tsx` | `FarmerStack` | فلاح | 2 |
| `(farmer)/feed-request.tsx` · `consignment-drop.tsx` · `account.tsx` | `FeedRequest` · `ConsignmentDrop` · `FarmerAccount` | فلاح | 7 |
| `(collector)/_layout.tsx` | `CollectorStack` | حالب | 2 |
| `(collector)/farmers.tsx` · `guarantee-list.tsx` · `guarantee-sign.tsx` | `Farmers` · `GuaranteeList` · `GuaranteeSign` | حالب | 7 |
| `(collector)/collect-debt.tsx` · `commission.tsx` | `CollectDebt` · `CollectorCommission` | حالب | 7 |

---

# 🚀 Sprint 1 Canvas: Foundation & Identity

**الهدف:** إقلاع التطبيق والتخزين الآمن، والتسجيل والدخول وحالات الحساب، والملف الشخصي.

### 📱 Dev M: FOUNDATION & IDENTITY (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 1.1 | Expo Router + providers (Query/Auth/Theme) + RTL + guard أولي<br>📁 `app.config.ts`, `eas.json`, `app/_layout.tsx`, `app/index.tsx`, `src/shared/theme/**`, `src/shared/i18n/ar.ts`<br>🧪 `app-boot.e2e.ts` | 1.25 يوم | ملفات الويب والباك | أسماء المسارات كما في الجدول |
| 1.2 | Bearer + `X-Request-Id` + ترجمة الأخطاء + تخزين آمن<br>📁 `src/shared/lib/http-client.ts`, `src/shared/lib/query-client.ts`, `src/shared/lib/error-map.ts`, `src/shared/storage/secure-store.ts`, `src/generated/**`<br>🧪 `http-client.spec.ts` | 1 يوم | AsyncStorage للتوكن | التوكن في SecureStore فقط |
| 1.3 | `useLogin`, `useRegister(FIELD_ROLES)`، **`useResubmit`**، شاشات `PENDING`/`FROZEN`/`REJECTED` برسالة حرفية<br>📁 `src/app/(auth)/login.tsx`, `register-request.tsx`, `pending-approval.tsx`, `frozen.tsx`, **`rejected.tsx`**, `src/features/auth/**`<br>🧪 `auth.e2e.ts` + `resubmit.spec.tsx` | 1.25 يوم | أدوار إدارية | لا أدوار إدارية من التطبيق؛ `REJECTED` يعرض `rejectionReason` من `/auth/me` فوق نموذج الهوية ولا يمرّ لغيره؛ `POST /auth/resubmit` بـ`Idempotency-Key` |
| 1.4 | `GET/PATCH /auth/me`، تغيير كلمة مرور، logout بحذف التوكن، رئيسية حسب الدور<br>📁 `src/app/(common)/home.tsx`, `profile.tsx`, `src/features/auth/application/use-me.ts`<br>🧪 `profile.e2e.ts` | 0.5 يوم | استدعاء `/users` | لا `/users` من التطبيق |

### 🔗 تكامل الخميس

`/auth/register` و`/auth/resubmit` → `RegisterRequest` و`ResubmitRequest`/`rejected` (موبايل) + `/portal/register` و`/portal/rejected` (ويب) · `/auth/login` → `Login` + `/admin/login` + `/portal/login` · `/auth/me` → `Profile` + `pending-approval`/`frozen`/`rejected`.

---

# 🚀 Sprint 2 Canvas: Role Stacks & Shared UI

**الهدف:** حزم الشاشات لكل دور، والمكوّنات المشتركة، والإشعارات وعرض السعر.

### 📱 Dev M: ROLE STACKS & SHARED UI (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 2.1 | ستة stack guards + تبويبات لكل دور<br>📁 `src/app/(common)/_layout.tsx`, `(field)/_layout.tsx`, `(trader)/_layout.tsx`, `(crusher)/_layout.tsx`, `(farmer)/_layout.tsx`, `(collector)/_layout.tsx`<br>🧪 `role-stack.spec.ts` | 1.25 يوم | مسارات دور آخر | لا يرى دور مسار دور آخر |
| 2.2 | مكوّنات مشتركة تُستخدم في كل المسارات<br>📁 `src/shared/ui/{button,card,input,weight-input,money-text,status-badge,empty-state,async-boundary}.tsx`<br>🧪 `ui.spec.tsx` | 1.25 يوم | حساب مالي داخل المكوّنات | `WeightInput` بالكغ، `MoneyText` من السنتات |
| 2.3 | قائمة الإشعارات وقراءة واحدة/الكل + عرض السعر المعتمد (قراءة)<br>📁 `src/app/(common)/notifications.tsx`, `src/features/notifications/**`, `src/features/prices/application/use-prices.ts`<br>🧪 `notifications.e2e.ts` | 0.75 يوم | كتابة الأسعار | شكل `{id,type,title,message,isRead,createdAt}` |
| 2.4 | RTL، الحالات الثلاث، استيراد golden dataset<br>📁 `src/shared/lib/rtl.ts`, `src/shared/ui/async-boundary.tsx`, `tools/fixtures/mobile.golden.json`<br>🧪 `three-states.spec.tsx` | 0.75 يوم | fixture مختلف عن الويب | نفس الـ fixture الذي يستخدمه الويب |

### 🔗 تكامل الخميس

`/notifications` → `Notifications` (موبايل) + `/portal/notifications` (ويب) · `/prices` → عرض قراءة في الطرفين · golden dataset → كل الفرق.

---

# 🚀 Sprint 3 Canvas: Shipment Capture & Market

**الهدف:** تصوير الشحنة وإرسالها والتحقق من السيارة، وقائمة الشحنات، وتصفح السوق.

### 📱 Dev M: SHIPMENT CAPTURE & MARKET (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 3.1 | `expo-image-picker` بحد 3 صور وجودة 0.7، ثم `POST /media` ⇒ `photoIds`<br>📁 `src/shared/media/{pick-images,upload-media}.ts`<br>🧪 `media.spec.ts` | 0.75 يوم | base64 في النموذج أو المسودة | لا base64 في النموذج أو المسودة |
| 3.2 | نموذج مادة/درجة/وزن/لوحة/سائق/منطقة تسليم + zod + حفظ مسودة + **معالجة `503 VEHICLE_CHECK_UNAVAILABLE`: تُحفظ المسودة ويظهر زر إعادة التحقق `POST /shipments/:id/verify`**<br>📁 `src/features/shipment/domain/schema.ts`, `src/app/(trader)/shipment-form.tsx`, `src/features/shipment/application/{use-create-shipment,use-verify-shipment}.ts`<br>🧪 `shipment-form.spec.ts` | 1.25 يوم | حساب سائق | بيانات السائق داخل الشحنة، لا حساب سائق؛ **تعطّل الواجهة الخارجية لا يعطّل حفظ المسودة أبداً** |
| 3.3 | قائمة وتفاصيل + timeline الحالات **بما فيها `EXPIRED` و`RELIST_REQUESTED`** + شارة `verification` (لوحة/سائق/وقت الفحص) + **أزرار ما بعد الانتهاء: «اطلب إعادة العرض» `POST /shipments/:id/relist-request` و«اسحب الشحنة» `POST /shipments/:id/withdraw`** + تنبيه انتهاء 72 ساعة<br>📁 `src/app/(trader)/shipments.tsx`, `shipment-detail.tsx`, `src/features/shipment/application/{use-shipments,use-relist-request,use-withdraw}.ts`<br>🧪 `shipment-list.e2e.ts` + `relist-withdraw.spec.tsx` | 1.25 يوم | إعادة عرض مباشرة (الطلب فقط) | `RELIST_APPROVAL_REQUIRED` و`INVALID_TRANSITION` (سحب محجوزة) تُعرض حرفياً؛ لا إعادة عرض مباشرة — الطلب فقط |
| 3.4 | تصفح `LISTED` بالبحث والفلاتر، عرض `traderLabel` الوصفي فقط<br>📁 `src/app/(field)/market.tsx`, `src/features/market/application/use-market.ts`<br>🧪 `market-anonymity.spec.tsx` | 0.75 يوم | اسم البائع وموقعه | **لا اسم ولا موقع للبائع** |

### 🔗 تكامل الخميس

`POST /shipments` و`/media` → `ShipmentForm` (موبايل) + `/admin/shipments` (اعتماد ويب) + `/portal/shipments` (قراءة) · `/shipments/:id/verify` → `ShipmentForm` (موبايل) · `/relist-request` و`/withdraw` → `ShipmentDetail` (موبايل) · `/verify-override` و`/relist` → `/admin/shipments` (ويب) · `/market` → `MarketList` (موبايل) + `/portal/market` (قراءة).

---

# 🚀 Sprint 4 Canvas: Booking & Deal

**الهدف:** حجز الشحنة بـ `Idempotency-Key` ومتابعة الصفقات.

### 📱 Dev M: BOOKING & DEAL (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 4.1 | `POST /deals/book` مع `paymentTerms` و`Idempotency-Key` محفوظ مع المسودة<br>📁 `src/shared/lib/idempotency.ts`, `src/app/(field)/book-shipment.tsx`, `src/features/deals/application/use-book-shipment.ts`<br>🧪 `book-idempotency.spec.ts` | 1.25 يوم | حجز بلا `Idempotency-Key` | أول حجز يربح؛ الطلب كله أو لا شيء |
| 4.2 | عرض `lockedPriceCents` وتنبيه أن تغيّر السعر المعتمد لا يمسّ الصفقة<br>📁 `(field)/book-shipment.tsx`<br>🧪 `locked-price.spec.tsx` | 0.75 يوم | إعادة حساب السعر | لا إعادة حساب السعر |
| 4.3 | قائمة وتفاصيل الصفقة بالحالة والوزن والسعر المثبت<br>📁 `src/app/(field)/deals.tsx`, `deal-detail.tsx`, `src/features/deals/application/use-deals.ts`<br>🧪 `deals.e2e.ts` | 1 يوم | هوية الطرف الآخر | لا هوية الطرف الآخر |
| 4.4 | رسائل `SHIPMENT_ALREADY_BOOKED` و`SHIPMENT_EXPIRED` و`CREDIT_LIMIT_EXCEEDED` و`GUARANTEE_CAP_EXCEEDED`<br>📁 `src/features/deals/presentation/errors.spec.ts`<br>🧪 يمرّ | 1 يوم | رسائل خارج `ERROR_MESSAGES` | من `ERROR_MESSAGES` |

### 🔗 تكامل الخميس

`POST /deals/book` → `BookShipment` (موبايل فقط) · `/deals/:id` → `DealDetails` (موبايل) + `/admin/deals` (اعتماد) + `/portal/deals` (قراءة).

---

# 🚀 Sprint 5 Canvas: Receiving & Confirmation

**الهدف:** استلام المجرشة بمعاينة الوزن، والتأكيد، والتأكيد التلقائي.

### 📱 Dev M: RECEIVING & CONFIRMATION (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 5.1 | إدخال `receivedWeightKg` بالكغ + **شاشة مراجعة إلزامية عبر `GET /delivery/:dealId/preview?receivedWeightKg=`: الوزن المحجوز، الفرق، حد التفاوت، `wouldOpenDispute`، ثم زر إرسال `POST /delivery/:dealId/receive` + ملاحظة**<br>📁 `src/app/(crusher)/delivery-receive.tsx`, `src/features/delivery/application/{use-receive,use-preview}.ts`<br>🧪 `receive.e2e.ts` + `weight-review.spec.tsx` | 1.5 يوم | `receive` قبل عرض المعاينة | لا إرسال أعمى — لا `receive` قبل عرض المعاينة؛ `PREVIEW` GET بلا كتابة ولا `Idempotency-Key` |
| 5.2 | تأكيد الاستلام + عرض التفاوت من الباك + توجيه إلى `DisputeNew` عند `WEIGHT_MISMATCH`<br>📁 `(crusher)/delivery-receive.tsx`, `src/features/delivery/application/use-confirm.ts`<br>🧪 `confirm.e2e.ts` | 1 يوم | قرار النزاع | لا قرار نزاع من التطبيق |
| 5.3 | عرض `autoConfirmAt` (48 ساعة) وتنبيه «تأكيد وشيك»، مع احترام `IN_DISPUTE`<br>📁 `(crusher)/delivery-receive.tsx`<br>🧪 `auto-confirm.spec.tsx` | 0.75 يوم | التأكيد أثناء النزاع | لا تأكيد أثناء النزاع |
| 5.4 | الحالات الثلاث + سحب للتحديث + أرقام كبيرة<br>📁 `src/features/delivery/presentation/states.spec.tsx`<br>🧪 يمرّ | 0.75 يوم | حساب التفاوت محلياً | لا حساب محلي للتفاوت — كل الأرقام من `preview` |

### 🔗 تكامل الخميس

`GET /delivery/:dealId/preview` و`/receive` و`/confirm` → `DeliveryReceive` (موبايل: معاينة ثم إرسال) + `/admin/deliveries` (نيابةً عن المجرشة ويب) + `/portal/deliveries/[id]` (قراءة) · `/payments/:id/result` → `/admin/payments` (ويب فقط).

---

# 🚀 Sprint 6 Canvas: Dispute Evidence

**الهدف:** فتح النزاع بالأدلة ومتابعة حالته.

### 📱 Dev M: DISPUTE EVIDENCE (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 6.1 | وصف + أدلة عبر `expo-image-picker` ⇒ `/media` ⇒ `evidenceIds` خلال 24 ساعة<br>📁 `src/app/(field)/dispute-new.tsx`, `src/features/disputes/application/use-open-dispute.ts`<br>🧪 `dispute-new.e2e.ts` | 1.25 يوم | قرار النزاع | `DISPUTE_WINDOW_CLOSED` و`EVIDENCE_REQUIRED` |
| 6.2 | قائمة وتفاصيل النزاع: الحالة، الأدلة، المبلغ المحجوز، القرار للقراءة، **وحالة المهلة `windowClosesAt` مع تنبيه `DISPUTE_WINDOW_CLOSED` وإظهار `windowReopenedAt` إن أعادت الإدارة الفتح**<br>📁 `src/features/disputes/application/use-disputes.ts`, `src/app/(field)/dispute-detail.tsx`<br>🧪 `dispute-detail.e2e.ts` | 1 يوم | إعادة فتح المهلة (ويب فقط) | لا إصدار قرار من التطبيق؛ إعادة الفتح من المالك/المكتب في الويب فقط |
| 6.3 | رسائل `AMOUNT_HELD_FOR_DISPUTE` و`DISPUTE_WINDOW_CLOSED`<br>📁 `src/shared/lib/error-map.ts` (توسيع), `(field)/dispute-new.tsx`<br>🧪 `dispute-errors.spec.ts` | 0.75 يوم | رسائل خارج `ERROR_MESSAGES` | من `ERROR_MESSAGES` |
| 6.4 | رفع صور متعددة، فشل رفع جزئي، إعادة محاولة بنفس `Idempotency-Key`<br>📁 `src/features/disputes/presentation/evidence.spec.tsx`<br>🧪 يمرّ | 1 يوم | صورة بلا `id` من الباك | لا صورة بلا `id` من الباك |

### 🔗 تكامل الخميس

`/disputes` و`/evidence` → `DisputeNew` (موبايل) + `/admin/disputes` (قرار ويب) + `/portal/disputes` (قراءة).

---

# 🚀 Sprint 7 Canvas: Farmer & Collector Cycle

**الهدف:** دورة الفلاح والحالب: العلف، الأمانة، الكفالة، التحصيل.

### 📱 Dev M: FARMER & COLLECTOR CYCLE (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 7.1 | طلب علف + عرض الدين والكفيل والرصيد من الباك **مع `balanceCents` و`balanceNegative`: الرصيد السالب يُعرض بالأحمر للفلاح ولا يُصفَّر ولا يُخفى**<br>📁 `src/app/(farmer)/feed-request.tsx`, `account.tsx`, `src/features/farmer/**`<br>🧪 `farmer.e2e.ts` | 1.25 يوم | السلفة وتصفير الرصيد | لا سلفة، لا جزء من شحنة؛ لا حساب محلي للرصيد |
| 7.2 | مادة/درجة/وزن/نقطة استلام + متابعة الحالة<br>📁 `src/app/(farmer)/consignment-drop.tsx`, `src/features/consignment/application/use-create-consignment.ts`<br>🧪 `consignment-drop.e2e.ts` | 1 يوم | السلفة | `NO_ADVANCE_ALLOWED` |
| 7.3 | عرض السقف والمتبقي + توقيع بإعادة إدخال كلمة المرور<br>📁 `src/app/(collector)/guarantee-list.tsx`, `guarantee-sign.tsx`, `src/features/guarantees/**`<br>🧪 `guarantee-sign.e2e.ts` | 1 يوم | حفظ كلمة المرور | `PASSWORD_RECHECK_REQUIRED` قبل التفعيل |
| 7.4 | تحصيل بإثبات تحويل + عرض عمولة 1% بعد تأكيد المالية + قائمة الفلاحين<br>📁 `src/app/(collector)/collect-debt.tsx`, `commission.tsx`, `farmers.tsx`<br>🧪 `collector.e2e.ts` | 0.75 يوم | حساب العمولة محلياً | العمولة من الباك لا من الحساب المحلي |

### 🔗 تكامل الخميس

`/farmers/feed-requests` و`/consignments` → `FeedRequest` و`ConsignmentDrop` (موبايل) + `/admin/consignments` · `/guarantees/:id/sign` و`/collect` → `GuaranteeSign` و`CollectDebt` (موبايل) + `/admin/guarantees`.

---

# 🚀 Sprint 8 Canvas: Offline Queue & Reliability

**الهدف:** المسودات وطابور العمليات دون اتصال والإشعارات الجهازية.

### 📱 Dev M: OFFLINE QUEUE & RELIABILITY (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 8.1 | حفظ مسودة بـ zod، إضافتها للطابور، إعادة التشغيل عند online<br>📁 `src/shared/storage/drafts.ts`, `src/shared/offline/queue.ts`, `@react-native-community/netinfo` ربط<br>🧪 `offline-queue.spec.ts` | 1.25 يوم | إرسال نموذج ناقص | نموذج ناقص لا يُرسل |
| 8.2 | تثبيت `Idempotency-Key` مع المسودة ومنع تكرار الإرسال<br>📁 `src/shared/lib/idempotency.ts`, `src/shared/offline/replay.ts`<br>🧪 `replay-dedupe.spec.ts` | 1 يوم | الإرسال المكرر | لا حجز ولا دفعة مكررة |
| 8.3 | استبعاد `DESTRUCTIVE` من إعادة التشغيل + شاشة «أعد التأكيد»<br>📁 `src/shared/offline/destructive.ts`<br>🧪 `destructive-guard.spec.ts` | 0.75 يوم | إعادة التأكيد تلقائياً | `POST /delivery/:dealId/confirm` لا يُعاد تلقائياً |
| 8.4 | إشعار جهازي لأحداث النزاع والتسوية وتأكيد الاستلام<br>📁 `src/shared/notifications/local.ts`, `expo-notifications`<br>🧪 `local-notifications.spec.ts` | 1 يوم | SMS وواتساب | داخلي فقط، لا SMS/واتساب |

### 🔗 تكامل الخميس

إعادة تشغيل الطابور على Staging بعد فصل الشبكة ووصلها · نفس `Idempotency-Key` يصل للباك مرة واحدة.

---

# 🚀 Sprint 9 Canvas: Hardening & Devices

**الهدف:** اختبار الأجهزة وحالات الحساب وإخفاء الهوية وتحسين الأداء.

### 📱 Dev M: HARDENING & DEVICES (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 9.1 | تجربة أندرويد وiOS وأحجام شاشات + RTL كامل<br>📁 `src/shared/theme/**`, كل `src/app/**`<br>🧪 `devices.e2e.ts` | 1 يوم | أسماء المسارات | أسماء المسارات لا تتغيّر |
| 9.2 | `PENDING`/`FROZEN` لا ينفّذ أي عملية من `MUTATIONS`، و`REJECTED` محبوس في `rejected.tsx` حتى `POST /auth/resubmit`<br>📁 `src/features/auth/presentation/account-status.spec.ts`<br>🧪 يمرّ | 1 يوم | تنفيذ أي عملية لحساب `PENDING`/`FROZEN` | الرسالة الحرفية |
| 9.3 | فحص إخفاء الهوية في السوق والصفقة والشحنة<br>📁 `src/features/market/presentation/anonymity.spec.ts`, `(field)/deal-detail.tsx`, `(trader)/shipment-detail.tsx`<br>🧪 يمرّ | 1 يوم | اسم أو موقع طرف آخر | لا اسم ولا موقع لطرف آخر |
| 9.4 | تحسين الذاكرة والصور وأزمنة التحميل + إصلاح ما رُحِّل<br>📁 `src/shared/ui/**`, `src/shared/media/pick-images.ts`<br>🧪 قياس زمن | 1 يوم | العقد | لا تغيير على العقد |

### 🔗 تكامل الخميس

مراجعة مصفوفة الأدوار مع الويب والباك · لا تغيير على `ENDPOINTS.md`.

---

# 🚀 Sprint 10 Canvas: Pilot & Build

**الهدف:** جلسات ميدانية على أجهزة حقيقية، ثم بناء النسخة التجريبية.

### 📱 Dev M: PILOT & BUILD (4 أيام)

| Ticket | المهمة | Est. Time | 🚫 لا تقترب من | 🔒 لا تغيّر |
|---|---|---|---|---|
| 10.1 | جلسة ميدانية: تسجيل شحنة ← تحقق السيارة ← اعتماد وعرض ← حجز ← تحميل ← معاينة الوزن ← استلام على أجهزة حقيقية<br>📁 `tools/e2e/trader-crusher.spec.ts`<br>🧪 يمرّ | 1.25 يوم | تغيير سير العمل المتفق عليه | سير العمل كما في العقد |
| 10.2 | جلسة: طلب علف ← كفالة ← تحصيل<br>📁 `tools/e2e/farmer-collector.spec.ts`<br>🧪 يمرّ | 1 يوم | تغيير سير العمل المتفق عليه | `FRM` و`GUA` |
| 10.3 | مطابقة أسماء الشاشات مع `ARCHITECTURE.md` + بناء APK/TestFlight<br>📁 `tools/scripts/screen-parity.ts`, `eas.json`<br>🧪 بناء نظيف | 1 يوم | تعديل Base URL | Base URL `/api/v1` |
| 10.4 | قائمة الشاشات والمسودات والطابور وطريقة البناء<br>📁 `docs/MOBILE-HANDOVER.md`<br>🧪 مراجعة الويب | 0.75 يوم | قرارات معلّقة | بلا قرارات معلّقة |

### 🔗 تكامل الخميس

التجربة الكاملة مع الباك والويب على Staging، ثم تسجيل نسخة الاختبار.

---

## ✅ تعريف الإنجاز

لا تُعتبر التذكرة مكتملة بدونه:

- [ ] الكود على Staging قبل نهاية الأربعاء، والتذكرة مجرَّبة على جهاز حقيقي.
- [ ] `pnpm lint:arch` و`pnpm tsc --noEmit` واختبار التذكرة يمرّون.
- [ ] كل شاشة فيها الحالات الثلاث، وكل خطأ مُترجم من `error.code`.
- [ ] كل عملية من `MUTATIONS` لها `Idempotency-Key`، وكل صورة لها `id` من `/media`.
- [ ] مراجعة الخميس من مطوّر الويب أو الباك، ثم إغلاق التذكرة.

---

## ⚖️ Notes for Developers

- التوكن في `expo-secure-store` فقط، ولا يُخزَّن في AsyncStorage أبداً.
- لا base64 في حالة النموذج ولا في المسودة: الصورة تُرفع فوراً ويُخزَّن `id` الناتج.
- العرض فقط في التطبيق: `formatMoney(cents)` و`formatWeight(kg)` هما العارضان الوحيدان، ولا حساب عمولة ولا رصيد.
- الواجهات بالعربية (RTL) من أول سبرنت.
- المدد من الخطة الأصلية، وهي 4 أيام كتابة في السبرنت.

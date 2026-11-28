export const FIELD_ROLES = ['TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR', 'INVESTOR'] as const;
export type FieldRole = (typeof FIELD_ROLES)[number];

export const STORAGE = {
  tokenKey: 'feed.auth.token',
  draftPrefix: 'feed.draft.',
  queueKey: 'feed.queue.v1',
} as const;

export const MEDIA = { maxPhotos: 3, quality: 0.7 } as const;

export const MUTATIONS = [
  'POST /auth/resubmit',
  'POST /shipments', 'POST /shipments/:id/verify',
  'POST /shipments/:id/relist-request', 'POST /shipments/:id/withdraw',
  'POST /deals/book', 'POST /delivery/:dealId/receive',
  'POST /delivery/:dealId/confirm', 'POST /disputes', 'POST /disputes/:id/evidence',
  'POST /consignments', 'POST /guarantees/:id/sign', 'POST /guarantees/:id/collect',
  'POST /farmers/feed-requests',
] as const;

export const PREVIEW = 'GET /delivery/:dealId/preview' as const;
export const DESTRUCTIVE = ['POST /delivery/:dealId/confirm'] as const;

export const ERROR_MESSAGES: Record<string, string> = {
  ACCOUNT_PENDING: 'طلبك بانتظار موافقة مدير المكتب',
  ACCOUNT_FROZEN: 'حسابك مجمَّد، يرجى التواصل مع الإدارة',
  SHIPMENT_ALREADY_BOOKED: 'الشحنة محجوزة لطرف آخر',
  SHIPMENT_NOT_LISTED: 'الشحنة ليست معروضة للحجز',
  SHIPMENT_EXPIRED: 'انتهت مدة عرض الشحنة',
  VEHICLE_CHECK_UNAVAILABLE: 'تعذّر التحقق من السيارة؛ حاول مجدداً لاحقاً',
  VEHICLE_MISMATCH: 'بيانات السيارة لا تتطابق مع سجل التحقق',
  RELIST_APPROVAL_REQUIRED: 'إعادة العرض تنتظر موافقة مدير المكتب',
  INVALID_TRANSITION: 'هذه الحالة غير مسموحة في هذا التوقيت',
  PRICE_NOT_APPROVED: 'لا يوجد سعر معتمد لهذه المادة',
  CREDIT_LIMIT_EXCEEDED: 'الشراء بالأجل يتجاوز السقف المسموح',
  CREDIT_ACCOUNT_FROZEN: 'حساب الائتمان مجمد',
  GUARANTEE_CAP_EXCEEDED: 'الطلب يتجاوز الفرق المتبقي من سقف الكفالة',
  NO_ACTIVE_GUARANTEE: 'لا يوجد كفيل نافذ لهذا الفلاح',
  APPROVAL_REQUIRED: 'لا تحميل قبل اعتماد الصفقة',
  WEIGHT_MISMATCH: 'فارق الوزن فوق التفاوت المسموح، فُتح نزاع تلقائياً',
  DISPUTE_WINDOW_CLOSED: 'انقضت مهلة فتح النزاع 24 ساعة',
  EVIDENCE_REQUIRED: 'النزاع يحتاج صوراً أو وزناً كدليل',
  PASSWORD_RECHECK_REQUIRED: 'يلزم إدخال كلمة المرور مجدداً',
  NO_ADVANCE_ALLOWED: 'لا سلفة عند تسليم المحصول بالأمانة',
  NAME_VIEW_NOT_ALLOWED: 'الاطلاع على هوية الأطراف مقتصر على الإدارة',
  VERIFICATION_REQUIRED: 'لا يُعرض للحجز قبل نجاح التحقق الخارجي',
  AMOUNT_HELD_FOR_DISPUTE: 'جزء من المبلغ محجوز لنزاع',
  UNAUTHORIZED: 'انتهت الجلسة، يرجى تسجيل الدخول مجدداً',
  FORBIDDEN: 'هذا الإجراء غير متاح لدورك',
  NOT_FOUND: 'العنصر المطلوب غير موجود',
  VALIDATION_ERROR: 'راجع البيانات المدخلة وحاول مجدداً',
  DUPLICATE_PHONE: 'رقم الهاتف مسجّل مسبقاً',
  CAPITAL_NOT_RECEIVED: 'لم يؤكد مدير المكتب استلام المبلغ بعد',
  OFFLINE_QUEUED: 'لا يوجد اتصال؛ حفظنا العملية وأعدنا إرسالها عند عودة الشبكة',
} as const;

export const VERIFICATION_STATUS: Record<string, { label: string; tone: 'ok' | 'warn' | 'bad' | 'muted' }> = {
  NOT_CHECKED: { label: 'لم يُفحص', tone: 'muted' },
  PENDING: { label: 'جارٍ التحقق', tone: 'muted' },
  VERIFIED: { label: 'مطابق', tone: 'ok' },
  MISMATCH: { label: 'غير مطابق', tone: 'bad' },
  NOT_FOUND: { label: 'اللوحة غير موجودة', tone: 'bad' },
  UNAVAILABLE: { label: 'تعذّر التحقق', tone: 'warn' },
  OVERRIDE: { label: 'تجاوز الإدارة', tone: 'warn' },
};

export const POLICY_VIEW = {
  toleranceBps: 50,
  autoConfirmHours: 48,
  disputeWindowHours: 24,
  shipmentExpiryHours: 72,
  payoutFreezeHours: 24,
} as const;

export const ROLE_LABELS: Record<string, string> = {
  TRADER: 'تاجر',
  CRUSHER: 'مجرشة',
  FARMER: 'فلاح',
  MILK_COLLECTOR: 'حالب',
  INVESTOR: 'مستثمر',
};

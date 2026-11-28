import { Injectable, OnModuleInit } from '@nestjs/common';
import { EVENTS } from '../../shared/domain/constants';
import { DomainEvent } from '../../shared/application/ports/event-bus';
import { EventBusImpl } from '../../shared/infrastructure/event-bus.impl';
import { NotificationsService } from '../notifications';

type NotificationKind = {
  type: NotificationType;
  title: string;
  message: (p: Record<string, unknown>) => string;
};

/** Contract notification types (ENDPOINTS.md §15 + farmer purchase payments). */
export const NOTIFICATION_TYPES = [
  'USER_APPROVED', 'USER_REJECTED', 'USER_FROZEN', 'PASSWORD_RESET',
  'SHIPMENT_REVIEWED', 'SHIPMENT_LISTED', 'SHIPMENT_EXPIRED', 'SHIPMENT_RELISTED',
  'VEHICLE_VERIFIED', 'VEHICLE_MISMATCH', 'VEHICLE_CHECK_FAILED',
  'DEAL_BOOKED', 'DEAL_APPROVED', 'DEAL_CANCELLED',
  'LOADING_RECORDED', 'ARRIVED', 'CONFIRMATION_DUE', 'AUTO_CONFIRMED',
  'DISPUTE_OPENED', 'DISPUTE_DECIDED', 'DISPUTE_WINDOW_REOPENED',
  'PAYMENT_RECORDED', 'PAYMENT_RESULT_CONFIRMED', 'PAYMENT_RESULT_FAILED',
  'SETTLEMENT_DUE', 'SETTLEMENT_EXECUTED', 'SETTLEMENT_DEFERRED',
  'CREDIT_FROZEN', 'GUARANTEE_SIGNED', 'DEBT_COLLECTED', 'FARMER_BALANCE_NEGATIVE',
  'INVESTOR_APPROVED', 'INVESTOR_CAPITAL_POSTED', 'INVESTOR_PROFIT_DUE', 'INVESTOR_PROFIT_PAID',
  'INVOICE_ISSUED',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

const isNotificationType = (value: unknown): value is NotificationType =>
  typeof value === 'string' && (NOTIFICATION_TYPES as readonly string[]).includes(value);

const text = (key: string, fallback: string) => (p: Record<string, unknown>) =>
  String(p[key] ?? fallback);

/** Default mapping for every one of the 31 EVENTS. */
export const KINDS: Record<string, NotificationKind> = {
  [EVENTS.userApproved]: { type: 'USER_APPROVED', title: 'تم اعتماد الحساب', message: text('message', 'تم اعتماد حسابك') },
  [EVENTS.userRejected]: { type: 'USER_REJECTED', title: 'تم رفض الحساب', message: text('reason', 'تم رفض طلب التسجيل') },
  [EVENTS.userFrozen]: { type: 'USER_FROZEN', title: 'تم تجميد الحساب', message: text('reason', 'تم تجميد حسابك') },
  [EVENTS.passwordReset]: { type: 'PASSWORD_RESET', title: 'إعادة تعيين كلمة المرور', message: text('reason', 'أُعيد تعيين كلمة المرور') },
  // No PRICE_CHANGED type exists in the contract; an approved price update is
  // delivered through the shipment review notification with an explicit title.
  [EVENTS.priceChanged]: { type: 'SHIPMENT_REVIEWED', title: 'تم تحديث السعر المعتمد', message: (p) => `السعر المعتمد لمادة ${String(p.materialId ?? '')}` },
  [EVENTS.shipmentApproved]: { type: 'SHIPMENT_REVIEWED', title: 'تمت مراجعة الشحنة', message: text('shipmentId', 'تمت مراجعة شحنتك') },
  [EVENTS.shipmentExpired]: { type: 'SHIPMENT_EXPIRED', title: 'انتهت مدة عرض الشحنة', message: text('shipmentId', 'انتهت مدة عرض الشحنة') },
  [EVENTS.shipmentRelisted]: { type: 'SHIPMENT_RELISTED', title: 'تمت إعادة عرض الشحنة', message: text('shipmentId', 'تمت إعادة عرض الشحنة') },
  [EVENTS.shipmentBooked]: { type: 'DEAL_BOOKED', title: 'تم حجز الشحنة', message: text('dealId', 'تم حجز الشحنة وإنشاء صفقة') },
  [EVENTS.vehicleVerified]: { type: 'VEHICLE_VERIFIED', title: 'نجح التحقق من السيارة', message: text('plateNumber', 'تم التحقق من بيانات السيارة') },
  [EVENTS.vehicleMismatch]: { type: 'VEHICLE_MISMATCH', title: 'تعارض في بيانات السيارة', message: text('message', 'بيانات السيارة لا تتطابق') },
  [EVENTS.vehicleCheckFailed]: { type: 'VEHICLE_CHECK_FAILED', title: 'تعذّر التحقق من السيارة', message: text('message', 'تعذّر الاتصال بواجهة التحقق') },
  [EVENTS.creditExceeded]: { type: 'CREDIT_FROZEN', title: 'تنبيه ائتماني', message: text('reason', 'تم تجاوز السقف الائتماني أو تجميد الحساب') },
  [EVENTS.guaranteeSigned]: { type: 'GUARANTEE_SIGNED', title: 'تم توقيع الكفالة', message: text('guaranteeId', 'أصبحت الكفالة نافذة') },
  [EVENTS.debtCollected]: { type: 'DEBT_COLLECTED', title: 'تم تحصيل دين', message: text('farmerId', 'تم تحصيل دين الفلاح') },
  [EVENTS.dealApproved]: { type: 'DEAL_APPROVED', title: 'تم اعتماد الصفقة', message: text('dealId', 'تم اعتماد الصفقة') },
  [EVENTS.dealCancelled]: { type: 'DEAL_CANCELLED', title: 'تم إلغاء الصفقة', message: text('reason', 'تم إلغاء الصفقة') },
  [EVENTS.deliveryConfirmed]: { type: 'AUTO_CONFIRMED', title: 'تم تأكيد الاستلام', message: text('dealId', 'تم تأكيد الاستلام') },
  [EVENTS.weightMismatch]: { type: 'DISPUTE_OPENED', title: 'فارق في الوزن', message: text('dealId', 'تم فتح نزاع بسبب فارق الوزن') },
  [EVENTS.paymentRecorded]: { type: 'PAYMENT_RECORDED', title: 'تم تسجيل دفعة', message: text('reference', 'تم تسجيل دفعة بانتظار التأكيد') },
  [EVENTS.paymentResultConfirmed]: { type: 'PAYMENT_RESULT_CONFIRMED', title: 'نجحت نتيجة الدفع', message: text('resultRef', 'تم تأكيد نتيجة الدفع') },
  [EVENTS.paymentResultFailed]: { type: 'PAYMENT_RESULT_FAILED', title: 'فشلت نتيجة الدفع', message: text('failureCode', 'فشلت عملية الدفع') },
  [EVENTS.commissionPosted]: { type: 'DEAL_APPROVED', title: 'تم احتساب عمولة', message: text('reference', 'تم تسجيل قيد العمولة') },
  [EVENTS.disputeOpened]: { type: 'DISPUTE_OPENED', title: 'تم فتح نزاع', message: text('disputeId', 'تم فتح نزاع جديد') },
  [EVENTS.disputeResolved]: { type: 'DISPUTE_DECIDED', title: 'تم البت في النزاع', message: text('disputeId', 'تم البت في النزاع') },
  [EVENTS.disputeWindowReopened]: { type: 'DISPUTE_WINDOW_REOPENED', title: 'أُعيد فتح مهلة النزاع', message: text('reason', 'أُعيد فتح مهلة النزاع 24 ساعة') },
  [EVENTS.settlementDue]: { type: 'SETTLEMENT_DUE', title: 'استحقاق تسوية', message: text('settlementId', 'لديك تسوية مستحقة') },
  [EVENTS.settlementExecuted]: { type: 'SETTLEMENT_EXECUTED', title: 'تم تنفيذ تسوية', message: text('settlementId', 'تم تنفيذ التسوية') },
  [EVENTS.settlementDeferred]: {
    type: 'SETTLEMENT_DEFERRED',
    title: 'تأجيل صرف التسوية',
    message: (p) => `صرف مستحقك مؤجل حتى انتهاء تجميد تغيير الحساب${p.deferredReason ? `: ${String(p.deferredReason)}` : ''}`,
  },
  [EVENTS.consignmentSold]: { type: 'DEAL_APPROVED', title: 'تم بيع الأمانة', message: text('consignmentId', 'تم بيع محصول الأمانة') },
  [EVENTS.farmerBalanceNegative]: { type: 'FARMER_BALANCE_NEGATIVE', title: 'رصيد فلاح سالب', message: text('farmerId', 'أصبح رصيد الفلاح سالباً') },
  [EVENTS.investorApproved]: { type: 'INVESTOR_APPROVED', title: 'تم اعتماد حساب المستثمر', message: text('message', 'تم اعتماد حسابك الاستثماري') },
  [EVENTS.investorCapitalPosted]: { type: 'INVESTOR_CAPITAL_POSTED', title: 'أُضيف المبلغ لرأس المال', message: text('message', 'تم تسجيل رأس مالك في الدفتر') },
  [EVENTS.investorProfitDue]: { type: 'INVESTOR_PROFIT_DUE', title: 'استحقاق أرباح المستثمر', message: text('monthKey', 'لديك أرباح مستحقة هذا الشهر') },
  [EVENTS.investorProfitPaid]: { type: 'INVESTOR_PROFIT_PAID', title: 'تم صرف أرباح المستثمر', message: text('monthKey', 'تم صرف أرباحك الشهرية') },
  [EVENTS.invoiceIssued]: { type: 'INVOICE_ISSUED', title: 'تم إصدار فاتورة', message: text('invoiceNumber', 'تم إصدار فاتورة جديدة') },
};

/**
 * Contract notification types that have no dedicated EVENTS entry. Services
 * emit them by attaching `notificationType` to an existing EVENTS event, so no
 * new event name is introduced (Sprint 8 · EVENTS-only rule).
 */
export const STAGE_KINDS: Record<string, NotificationKind> = {
  SHIPMENT_LISTED: { type: 'SHIPMENT_LISTED', title: 'تم عرض الشحنة', message: text('shipmentId', 'أُضيفت شحنتك إلى السوق') },
  LOADING_RECORDED: { type: 'LOADING_RECORDED', title: 'تم تسجيل التحميل', message: text('dealId', 'تم تسجيل وزن التحميل') },
  ARRIVED: { type: 'ARRIVED', title: 'وصلت الشحنة', message: text('dealId', 'وصلت الشحنة إلى المجرشة') },
  CONFIRMATION_DUE: { type: 'CONFIRMATION_DUE', title: 'تأكيد الاستلام مطلوب', message: text('dealId', 'لديك 48 ساعة لتأكيد الاستلام') },
};

const USER_ID_KEYS = [
  'userId', 'actorId', 'traderId', 'buyerId', 'sellerId', 'crusherId',
  'farmerId', 'collectorId', 'partyId', 'investorId',
];

@Injectable()
export class OutboxEventHandlers implements OnModuleInit {
  constructor(
    private readonly bus: EventBusImpl,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    for (const eventType of Object.keys(KINDS)) {
      this.bus.subscribe(eventType, 'outbox.notifications', (event) =>
        this.notify(event),
      );
    }
  }

  private kindFor(event: DomainEvent): NotificationKind | undefined {
    const payload = event.payload;
    const requested = payload['notificationType'];
    if (isNotificationType(requested)) {
      const stage = STAGE_KINDS[requested];
      if (stage) return stage;
      const base = Object.values(KINDS).find((kind) => kind.type === requested);
      if (base) return base;
    }
    return KINDS[event.type];
  }

  private async notify(event: DomainEvent): Promise<void> {
    const kind = this.kindFor(event);
    if (!kind) return;
    const payload = event.payload;
    const title = typeof payload['notificationTitle'] === 'string'
      ? String(payload['notificationTitle'])
      : kind.title;
    const message = typeof payload['notificationMessage'] === 'string'
      ? () => String(payload['notificationMessage'])
      : kind.message;

    const ids = new Set<string>();
    for (const key of USER_ID_KEYS) {
      const value = payload[key];
      if (typeof value === 'string' && value) ids.add(value);
    }
    const audience = payload['notifyUserIds'];
    if (Array.isArray(audience)) {
      for (const id of audience) if (typeof id === 'string' && id) ids.add(id);
    }
    for (const userId of ids) {
      await this.notifications.push({ userId, type: kind.type, title, message: message(payload) });
    }
  }
}

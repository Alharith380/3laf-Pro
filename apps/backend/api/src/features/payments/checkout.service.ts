import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { PrismaUnitOfWork, asPrisma } from '../../database/unit-of-work';
import { DomainError } from '../../shared/domain/domain-error';
import { EVENTS } from '../../shared/domain/constants';
import { config } from '../../shared/infrastructure/config';
import { Tx } from '../../shared/application/ports/unit-of-work';
import { PseudonymService, ShipmentService } from '../shipment';
import { PricesService } from '../prices';
import { GuaranteesService } from '../guarantees';
import { LedgerService } from '../ledger';
import { OutboxWriterImpl } from '../outbox';
import {
  PAYMENT_GATEWAY,
  PaymentGateway,
  PaymentWebhookEvent,
} from './payment-gateway.port';

export interface Caller {
  id: string;
  role: string;
}

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

/** Same accepted vehicle states as ShipmentService.requireBookableIn. */
const VERIFIED = ['VERIFIED', 'OVERRIDE'];

/** priceCents is per TON, weightKg is KG — identical rule to deals.service. */
function amountFrom(priceCents: bigint, weightKg: bigint): bigint {
  if (weightKg <= 0n || priceCents <= 0n) return 0n;
  const product = priceCents * weightKg;
  return (product + 500n) / 1_000n;
}

/** The subset of a CheckoutSession row the webhook needs while it holds the lock. */
type LockedSession = {
  id: string;
  status: string;
  userId: string;
  shipmentId: string;
  amountCents: bigint;
  currency: string;
  stripeSessionId: string | null;
  dealId: string | null;
  paymentId: string | null;
  invoiceId: string | null;
};

/**
 * Farmer purchase payments — Stripe Checkout + invoices.
 *
 * Flow (mirrors the `CheckoutSession` model comment):
 *  1. POST /payments/checkout stores a PENDING CheckoutSession and redirects
 *     the buyer to Stripe. Nothing is booked yet.
 *  2. The verified Stripe webhook finalises it ATOMICALLY: Deal + Payment(CARD)
 *     + LedgerEntry + Invoice, all in one transaction.
 *  3. Idempotency is held by a `FOR UPDATE` lock on the session row, so a
 *     retried webhook can never book the shipment twice (Stripe retries
 *     `checkout.session.completed` until it gets a 2xx).
 *
 * The ledger entry reuses the existing payments convention (CASH_BANK /
 * CRUSHER_RECEIVABLE) so a card payment is indistinguishable from a manual
 * confirmed payment.
 */
@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly shipments: ShipmentService,
    private readonly prices: PricesService,
    private readonly guarantees: GuaranteesService,
    private readonly ledger: LedgerService,
    private readonly pseudonym: PseudonymService,
    private readonly outbox: OutboxWriterImpl,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  /**
   * POST /payments/checkout — creates the pending session and the Stripe
   * Checkout URL. Requires an Idempotency-Key, exactly like POST /deals/book.
   */
  async createSession(
    input: { shipmentId: string },
    caller: Caller,
    idempotencyKey?: string,
  ): Promise<Record<string, unknown>> {
    if (!idempotencyKey?.trim()) {
      throw new DomainError('VALIDATION_ERROR', 'Idempotency-Key مطلوب لبدء الدفع', [
        { path: 'Idempotency-Key' },
      ]);
    }

    // Replaying the same key must never price the shipment twice or call Stripe
    // again — return the session we already started.
    const replay = await this.prisma.checkoutSession.findUnique({
      where: { idempotencyKey },
    });
    if (replay) {
      this.assertReplay(replay, input.shipmentId, caller.id);
      return this.resume(replay.id);
    }

    const shipment = await this.shipments.requireById(input.shipmentId);
    this.assertBookable(shipment);
    const locked = await this.prices.getLockedPrice(
      shipment.materialId,
      shipment.gradeId,
      new Date(),
    );
    const amountCents = amountFrom(locked.priceCents, shipment.expectedWeightKg);
    if (amountCents <= 0n) {
      throw new DomainError('VALIDATION_ERROR', 'قيمة الدفع يجب أن تكون موجبة');
    }

    // A farmer still needs a live guarantee even though the cash arrives now:
    // the booking it funds is only approved later, by the office.
    if (caller.role === 'FARMER') {
      const farmer = await this.prisma.farmer.findUnique({
        where: { userId: caller.id },
        select: { id: true },
      });
      if (!farmer) {
        throw new DomainError('NO_ACTIVE_GUARANTEE', 'الفلاح ليس لديه كفيل نافذ');
      }
      const check = await this.guarantees.verifyGuarantee({
        farmerId: farmer.id,
        amountCents,
      });
      if (!check.ok) {
        throw new DomainError(
          check.code ?? 'NO_ACTIVE_GUARANTEE',
          check.code === 'GUARANTEE_CAP_EXCEEDED'
            ? 'الطلب يتجاوز الفرق المتبقي من سقف الكفالة'
            : 'الفلاح ليس لديه كفيل نافذ',
        );
      }
    }

    let created: { id: string };
    try {
      created = await this.prisma.checkoutSession.create({
        data: {
          userId: caller.id,
          shipmentId: input.shipmentId,
          amountCents,
          currency: 'usd',
          status: 'PENDING',
          idempotencyKey,
        },
        select: { id: true },
      });
    } catch (error) {
      // Two requests raced on the same key: the winner's row is the truth.
      if ((error as { code?: string }).code === 'P2002') {
        const winner = await this.prisma.checkoutSession.findUnique({
          where: { idempotencyKey },
        });
        if (!winner) throw error;
        this.assertReplay(winner, input.shipmentId, caller.id);
        return this.resume(winner.id);
      }
      throw error;
    }

    return this.resume(created.id);
  }

  /** GET /payments/checkout/:id — lets the client poll after redirecting back. */
  async getSession(id: string, caller: Caller): Promise<Record<string, unknown>> {
    const row = await this.prisma.checkoutSession.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'جلسة الدفع غير موجودة');
    if (row.userId !== caller.id && !ADMIN.includes(caller.role)) {
      throw new DomainError('FORBIDDEN', 'جلسة الدفع لا تخصك');
    }
    return this.view(row);
  }

  /**
   * Ensures the Stripe session exists for a stored CheckoutSession and returns
   * its redirect URL. Safe to call repeatedly for the same row.
   */
  private async resume(id: string): Promise<Record<string, unknown>> {
    const row = await this.prisma.checkoutSession.findUnique({ where: { id } });
    if (!row) throw new DomainError('NOT_FOUND', 'جلسة الدفع غير موجودة');

    if (row.status !== 'PENDING') return this.view(row, await this.urlOf(row.stripeSessionId));

    if (row.stripeSessionId) {
      return this.view(row, await this.urlOf(row.stripeSessionId));
    }

    const shipment = await this.shipments.requireById(row.shipmentId);
    const session = await this.gateway.createCheckout({
      internalSessionId: row.id,
      shipmentId: row.shipmentId,
      userId: row.userId,
      amountCents: row.amountCents,
      currency: row.currency,
      successUrl: config.stripeSuccessUrl,
      cancelUrl: config.stripeCancelUrl,
      idempotencyKey: `checkout_session_${row.id}`,
    });

    const updated = await this.prisma.checkoutSession.update({
      where: { id: row.id },
      data: {
        stripeSessionId: session.providerSessionId,
        expiresAt: session.expiresAt ?? null,
      },
    });
    void shipment;
    return this.view(updated, session.url ?? undefined);
  }

  /**
   * POST /payments/checkout/webhook — signature is always verified by the
   * configured payment gateway; a bad or missing signature fails closed.
   */
  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<Record<string, unknown>> {
    const event = await this.gateway.constructWebhookEvent(rawBody, signature);

    if (event.type === 'checkout.completed') {
      return this.onCompleted(event);
    }
    if (event.type === 'checkout.failed') {
      return this.onFailed(event.providerSessionId, event.reason);
    }
    if (event.type === 'checkout.expired') {
      return this.onExpired(event.providerSessionId);
    }
    return {
      received: true,
      handled: false,
      type: event.rawType,
    };
  }

  /** Success path: books the shipment and issues the invoice, once. */
  private async onCompleted(
    event: Extract<PaymentWebhookEvent, { type: 'checkout.completed' }>,
  ): Promise<Record<string, unknown>> {
    const row = await this.requireByStripeId(event.providerSessionId);

    if (event.amountTotal != null && event.amountTotal !== row.amountCents) {
      // Never book at a price we did not quote.
      return this.onFailed(event.providerSessionId, 'المبلغ المدفوع لا يطابق المبلغ المعروض');
    }

    const result = await this.unitOfWork.run((tx) =>
      this.finalize(tx, row.id, event.providerSessionId, event.paymentIntentId ?? null),
    );
    return { received: true, handled: true, ...result };
  }

  private async onFailed(
    providerSessionId: string,
    reason: string,
  ): Promise<Record<string, unknown>> {
    const row = await this.requireByStripeId(providerSessionId);
    const updated = await this.prisma.checkoutSession.updateMany({
      where: { id: row.id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: reason },
    });
    return { received: true, handled: updated.count > 0, id: row.id, status: 'FAILED' };
  }

  private async onExpired(providerSessionId: string): Promise<Record<string, unknown>> {
    const row = await this.requireByStripeId(providerSessionId);
    const updated = await this.prisma.checkoutSession.updateMany({
      where: { id: row.id, status: 'PENDING' },
      data: { status: 'EXPIRED', failureReason: 'انتهت مهلة الدفع' },
    });
    return { received: true, handled: updated.count > 0, id: row.id, status: 'EXPIRED' };
  }

  /**
   * The single write path. Everything below runs inside the caller's
   * transaction, so a partial booking can never survive a failed webhook.
   */
  private async finalize(
    tx: Tx,
    sessionId: string,
    providerSessionId: string,
    paymentIntentId: string | null,
  ): Promise<Record<string, unknown>> {
    const db = asPrisma(tx);

    // Lock the session first: a concurrent retry blocks here, then observes
    // COMPLETED and returns without booking anything.
    const rows = await db.$queryRaw<LockedSession[]>`
      SELECT id, status, "userId", "shipmentId", "amountCents", currency, "stripeSessionId",
             "dealId", "paymentId", "invoiceId"
      FROM "CheckoutSession" WHERE id = ${sessionId} FOR UPDATE`;
    const session = rows[0];
    if (!session) throw new DomainError('NOT_FOUND', 'جلسة الدفع غير موجودة');
    if (session.status !== 'PENDING') {
      return {
        id: session.id,
        status: session.status,
        duplicate: true,
        dealId: session.dealId,
        paymentId: session.paymentId,
        invoiceId: session.invoiceId,
      };
    }

    const shipment = await this.shipments.requireBookableIn(tx, session.shipmentId);
    const locked = await this.prices.getLockedPrice(
      shipment.materialId,
      shipment.gradeId,
      new Date(),
    );

    const deal = await db.deal.create({
      data: {
        shipmentId: session.shipmentId,
        buyerId: session.userId,
        sellerId: shipment.traderId,
        status: 'PENDING_APPROVAL',
        paymentTerms: 'CASH',
        lockedPriceCents: locked.priceCents,
        lockedWeightKg: shipment.expectedWeightKg,
        buyerLabel: this.pseudonym.buyerLabel(session.userId),
        traderLabel: this.pseudonym.traderLabel(shipment.traderId),
      },
    });

    const farmer = await db.farmer.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (farmer) {
      await this.guarantees.consumeIn(tx, farmer.id, session.amountCents);
    }

    await db.shipment.update({
      where: { id: session.shipmentId },
      data: { status: 'BOOKED' },
    });

    // The payment gateway is the authority on the reference; the provider session id
    // is the fallback for payments completed without a payment intent.
    const reference = paymentIntentId ?? providerSessionId ?? session.stripeSessionId!;

    const now = new Date();
    const payment = await db.payment.create({
      data: {
        partyId: session.userId,
        amountCents: session.amountCents,
        paidAt: now,
        method: 'CARD',
        reference,
        recordStatus: 'CONFIRMED',
        status: 'PAID',
        confirmedAt: now,
        suspense: false,
        createdBy: session.userId,
        note: `بوابة دفع ${this.gateway.provider} ${providerSessionId}`,
      },
    });
    await db.paymentResult.create({
      data: {
        paymentId: payment.id,
        reference,
        status: 'CONFIRMED',
        resultRef: providerSessionId,
      },
    });

    // Same accounts a manual confirmed payment posts (payments.service).
    await this.ledger.postEntry(tx, {
      reference: `PAY-${reference}`,
      debit: 'CASH_BANK',
      credit: 'CRUSHER_RECEIVABLE',
      amountCents: session.amountCents,
      createdBy: session.userId,
      idempotencyKey: `checkout-${session.id}`,
      note: 'دفع بطاقة إلكترونية',
      debitPartyId: session.userId,
      creditPartyId: session.userId,
    });

    const invoice = await db.invoice.create({
      data: {
        number: await this.nextInvoiceNumber(tx),
        dealId: deal.id,
        partyId: session.userId,
        amountCents: session.amountCents,
        currency: 'USD',
        status: 'PAID',
        paidAt: now,
        paymentId: payment.id,
        lineItems: [
          {
            description: `شحنة ${session.shipmentId}`,
            shipmentId: session.shipmentId,
            materialId: shipment.materialId,
            gradeId: shipment.gradeId,
            weightKg: shipment.expectedWeightKg.toString(),
            priceCentsPerTon: locked.priceCents.toString(),
            amountCents: session.amountCents.toString(),
          },
        ],
      },
    });

    await db.checkoutSession.update({
      where: { id: session.id },
      data: {
        status: 'COMPLETED',
        dealId: deal.id,
        paymentId: payment.id,
        invoiceId: invoice.id,
        paymentIntentId: paymentIntentId ?? session.stripeSessionId,
      },
    });

    await db.auditEntry.create({
      data: {
        actorId: session.userId,
        actorRole: 'SYSTEM',
        entityType: 'CheckoutSession',
        entityId: session.id,
        action: 'checkout.completed',
        after: {
          dealId: deal.id,
          paymentId: payment.id,
          invoiceId: invoice.id,
          invoiceNumber: invoice.number,
          amountCents: session.amountCents.toString(),
        } as never,
      },
    });

    // Three separate events so each maps to exactly one notification type.
    await this.outbox.append(tx, {
      type: EVENTS.invoiceIssued,
      payload: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        dealId: deal.id,
        userId: session.userId,
        partyId: session.userId,
        amountCents: session.amountCents.toString(),
      },
    });
    await this.outbox.append(tx, {
      type: EVENTS.paymentResultConfirmed,
      payload: {
        paymentId: payment.id,
        reference,
        userId: session.userId,
        amountCents: session.amountCents.toString(),
      },
    });
    await this.outbox.append(tx, {
      type: EVENTS.shipmentBooked,
      payload: {
        dealId: deal.id,
        shipmentId: session.shipmentId,
        buyerId: session.userId,
        sellerId: shipment.traderId,
        userId: session.userId,
      },
    });

    return {
      id: session.id,
      status: 'COMPLETED',
      dealId: deal.id,
      paymentId: payment.id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.number,
      amountCents: session.amountCents,
    };
  }

  /** Invoice numbers come from a locked singleton, same pattern as receipts. */
  private async nextInvoiceNumber(tx: Tx): Promise<string> {
    const db = asPrisma(tx);
    const rows = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "InvoiceSequence" WHERE id = 'singleton' FOR UPDATE`;
    if (rows.length === 0) {
      await db.invoiceSequence.create({ data: { id: 'singleton', nextValue: 1 } });
    }
    const current = await db.invoiceSequence.findUnique({ where: { id: 'singleton' } });
    const next = current?.nextValue ?? 1;
    await db.invoiceSequence.update({
      where: { id: 'singleton' },
      data: { nextValue: next + 1 },
    });
    return `INV-${String(next).padStart(6, '0')}`;
  }

  private async requireByStripeId(stripeSessionId: string): Promise<{
    id: string;
    status: string;
    userId: string;
    shipmentId: string;
    amountCents: bigint;
    currency: string;
    stripeSessionId: string | null;
  }> {
    const row = await this.prisma.checkoutSession.findUnique({
      where: { stripeSessionId },
    });
    if (!row) throw new DomainError('NOT_FOUND', 'جلسة الدفع غير موجودة');
    return row;
  }

  /** A reused key must describe the same requested checkout. */
  private assertReplay(
    row: { shipmentId: string; userId: string },
    shipmentId: string,
    userId: string,
  ): void {
    if (row.shipmentId !== shipmentId || row.userId !== userId) {
      throw new DomainError(
        'IDEMPOTENCY_CONFLICT',
        'مفتاح التكرار مستخدم بطلب مختلف',
      );
    }
  }

  private assertBookable(shipment: {
    status: string;
    verification: string;
    expiresAt: Date | null;
  }): void {
    if (shipment.status === 'EXPIRED' || (shipment.expiresAt && shipment.expiresAt <= new Date())) {
      throw new DomainError('SHIPMENT_EXPIRED', 'انتهت مدة عرض الشحنة', [], 410);
    }
    if (shipment.status !== 'LISTED') {
      throw new DomainError('SHIPMENT_NOT_LISTED', 'الشحنة ليست معروضة للحجز');
    }
    if (!VERIFIED.includes(shipment.verification)) {
      throw new DomainError('VERIFICATION_REQUIRED', 'لا يمكن حجز شحنة بلا تحقق ناجح');
    }
  }

  private async urlOf(providerSessionId: string | null): Promise<string | undefined> {
    if (!providerSessionId) return undefined;
    try {
      const session = await this.gateway.retrieveCheckout(providerSessionId);
      return session.url ?? undefined;
    } catch {
      return undefined;
    }
  }

  private view(row: {
    id: string;
    userId: string;
    shipmentId: string;
    amountCents: bigint;
    currency: string;
    status: string;
    stripeSessionId: string | null;
    dealId: string | null;
    paymentId: string | null;
    invoiceId: string | null;
    failureReason: string | null;
    expiresAt: Date | null;
    createdAt: Date;
  }, url?: string): Record<string, unknown> {
    return {
      id: row.id,
      shipmentId: row.shipmentId,
      amountCents: row.amountCents,
      currency: row.currency,
      status: row.status,
      dealId: row.dealId,
      paymentId: row.paymentId,
      invoiceId: row.invoiceId,
      failureReason: row.failureReason,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
      ...(url ? { url } : {}),
    };
  }
}

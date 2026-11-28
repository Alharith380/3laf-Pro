import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';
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
  private stripeClient: Stripe | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly unitOfWork: PrismaUnitOfWork,
    private readonly shipments: ShipmentService,
    private readonly prices: PricesService,
    private readonly guarantees: GuaranteesService,
    private readonly ledger: LedgerService,
    private readonly pseudonym: PseudonymService,
    private readonly outbox: OutboxWriterImpl,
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
    if (replay) return this.resume(replay.id);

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
        return this.resume(idempotencyKey);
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

    const gateway = this.gateway();
    const shipment = await this.shipments.requireById(row.shipmentId);
    const session = await gateway.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: row.id,
      metadata: { checkoutSessionId: row.id, shipmentId: row.shipmentId, userId: row.userId },
      success_url: config.stripeSuccessUrl,
      cancel_url: config.stripeCancelUrl,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: row.currency,
            unit_amount: this.unitAmount(row.amountCents),
            product_data: { name: `شحنة ${row.shipmentId}` },
          },
        },
      ],
    });

    const updated = await this.prisma.checkoutSession.update({
      where: { id: row.id },
      data: {
        stripeSessionId: session.id,
        expiresAt: session.expires_at ? new Date(session.expires_at * 1000) : null,
      },
    });
    void shipment;
    return this.view(updated, session.url ?? undefined);
  }

  /**
   * POST /payments/checkout/webhook — signature is always verified; a bad or
   * missing secret fails closed rather than trusting the payload.
   */
  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<Record<string, unknown>> {
    if (!config.stripeWebhookSecret) {
      throw new DomainError('PAYMENT_GATEWAY_UNAVAILABLE', 'بوابة الدفع غير مهيأة');
    }
    if (!rawBody || !signature) {
      throw new DomainError('VALIDATION_ERROR', 'توقيع Stripe مفقود');
    }

    let event: Stripe.Event;
    try {
      event = Stripe.webhooks.constructEvent(rawBody, signature, config.stripeWebhookSecret);
    } catch {
      throw new DomainError('UNAUTHORIZED', 'توقيع Stripe غير صالح');
    }

    if (event.type === 'checkout.session.completed') {
      return this.onCompleted(event.data.object as Stripe.Checkout.Session);
    }
    if (event.type === 'checkout.session.async_payment_failed') {
      return this.onFailed(event.data.object as Stripe.Checkout.Session, 'فشلت عملية الدفع');
    }
    if (event.type === 'checkout.session.expired') {
      return this.onExpired(event.data.object as Stripe.Checkout.Session);
    }
    // Anything else is acknowledged so Stripe stops retrying it.
    return { received: true, handled: false, type: event.type };
  }

  /** Success path: books the shipment and issues the invoice, once. */
  private async onCompleted(stripeSession: Stripe.Checkout.Session): Promise<Record<string, unknown>> {
    const row = await this.requireByStripeId(stripeSession.id);

    if (
      stripeSession.amount_total != null &&
      BigInt(stripeSession.amount_total) !== row.amountCents
    ) {
      // Never book at a price we did not quote.
      return this.onFailed(stripeSession, 'المبلغ المدفوع لا يطابق المبلغ المعروض');
    }

    const result = await this.unitOfWork.run((tx) => this.finalize(tx, row.id, stripeSession));
    return { received: true, handled: true, ...result };
  }

  private async onFailed(
    stripeSession: Stripe.Checkout.Session,
    reason: string,
  ): Promise<Record<string, unknown>> {
    const row = await this.requireByStripeId(stripeSession.id);
    const updated = await this.prisma.checkoutSession.updateMany({
      where: { id: row.id, status: 'PENDING' },
      data: { status: 'FAILED', failureReason: reason },
    });
    return { received: true, handled: updated.count > 0, id: row.id, status: 'FAILED' };
  }

  private async onExpired(stripeSession: Stripe.Checkout.Session): Promise<Record<string, unknown>> {
    const row = await this.requireByStripeId(stripeSession.id);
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
    stripeSession: Stripe.Checkout.Session,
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

    // Stripe is the authority on the reference; the session id is the fallback
    // for payments completed without a PaymentIntent (e.g. some local methods).
    const reference =
      (stripeSession.payment_intent as string | null) ?? stripeSession.id ?? session.stripeSessionId!;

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
        note: `Stripe ${stripeSession.id}`,
      },
    });
    await db.paymentResult.create({
      data: {
        paymentId: payment.id,
        reference,
        status: 'CONFIRMED',
        resultRef: stripeSession.id,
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
        paymentIntentId:
          (stripeSession.payment_intent as string | null) ?? session.stripeSessionId,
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

  private gateway(): Stripe {
    if (!config.stripeSecretKey) {
      throw new DomainError('PAYMENT_GATEWAY_UNAVAILABLE', 'بوابة الدفع غير مهيأة');
    }
    if (!this.stripeClient) {
      this.stripeClient = new Stripe(config.stripeSecretKey);
    }
    return this.stripeClient;
  }

  private async urlOf(stripeSessionId: string | null): Promise<string | undefined> {
    if (!stripeSessionId) return undefined;
    try {
      const session = await this.gateway().checkout.sessions.retrieve(stripeSessionId);
      return session.url ?? undefined;
    } catch {
      return undefined;
    }
  }

  private unitAmount(amountCents: bigint): number {
    if (amountCents > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new DomainError('AMOUNT_TOO_LARGE', 'قيمة الدفع تتجاوز الحد المسموح');
    }
    return Number(amountCents);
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

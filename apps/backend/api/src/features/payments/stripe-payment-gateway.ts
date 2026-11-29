import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import { config } from '../../shared/infrastructure/config';
import { DomainError } from '../../shared/domain/domain-error';
import {
  CreatePaymentCheckoutInput,
  CreatePaymentCheckoutResult,
  PaymentGateway,
  PaymentWebhookEvent,
  RetrievedPaymentCheckout,
} from './payment-gateway.port';

@Injectable()
export class StripePaymentGateway implements PaymentGateway {
  readonly provider = 'stripe';
  private client: Stripe | null = null;

  private gateway(): Stripe {
    if (!config.stripeSecretKey) {
      throw new DomainError('PAYMENT_GATEWAY_UNAVAILABLE', 'بوابة الدفع غير مهيأة');
    }
    if (!this.client) {
      this.client = new Stripe(config.stripeSecretKey);
    }
    return this.client;
  }

  async createCheckout(input: CreatePaymentCheckoutInput): Promise<CreatePaymentCheckoutResult> {
    const session = await this.gateway().checkout.sessions.create(
      {
        mode: 'payment',
        client_reference_id: input.internalSessionId,
        metadata: {
          checkoutSessionId: input.internalSessionId,
          shipmentId: input.shipmentId,
          userId: input.userId,
        },
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: input.currency,
              unit_amount: this.unitAmount(input.amountCents),
              product_data: { name: `شحنة ${input.shipmentId}` },
            },
          },
        ],
      },
      { idempotencyKey: input.idempotencyKey },
    );

    return {
      providerSessionId: session.id,
      url: session.url,
      expiresAt: session.expires_at ? new Date(session.expires_at * 1000) : null,
      paymentIntentId: (session.payment_intent as string | null) ?? null,
    };
  }

  async retrieveCheckout(providerSessionId: string): Promise<RetrievedPaymentCheckout> {
    const session = await this.gateway().checkout.sessions.retrieve(providerSessionId);
    return {
      providerSessionId: session.id,
      url: session.url ?? undefined,
      paymentIntentId: (session.payment_intent as string | null) ?? null,
      amountTotal: session.amount_total != null ? BigInt(session.amount_total) : null,
    };
  }

  async constructWebhookEvent(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ): Promise<PaymentWebhookEvent> {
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
      const s = event.data.object as Stripe.Checkout.Session;
      return {
        type: 'checkout.completed',
        providerSessionId: s.id,
        paymentIntentId: (s.payment_intent as string | null) ?? null,
        amountTotal: s.amount_total != null ? BigInt(s.amount_total) : null,
      };
    }
    if (event.type === 'checkout.session.async_payment_failed') {
      return { type: 'checkout.failed', providerSessionId: (event.data.object as Stripe.Checkout.Session).id, reason: 'فشلت عملية الدفع' };
    }
    if (event.type === 'checkout.session.expired') {
      return { type: 'checkout.expired', providerSessionId: (event.data.object as Stripe.Checkout.Session).id };
    }
    return { type: 'unknown', provider: this.provider, rawType: event.type };
  }

  private unitAmount(amountCents: bigint): number {
    if (amountCents > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new DomainError('AMOUNT_TOO_LARGE', 'قيمة الدفع تتجاوز الحد المسموح');
    }
    return Number(amountCents);
  }
}

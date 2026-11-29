export type PaymentCheckoutStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';

export interface CreatePaymentCheckoutInput {
  internalSessionId: string;
  shipmentId: string;
  userId: string;
  amountCents: bigint;
  currency: string;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
}

export interface CreatePaymentCheckoutResult {
  providerSessionId: string;
  url?: string | null;
  expiresAt?: Date | null;
  paymentIntentId?: string | null;
}

export interface RetrievedPaymentCheckout {
  providerSessionId: string;
  url?: string | null;
  paymentIntentId?: string | null;
  amountTotal?: bigint | null;
}

export type PaymentWebhookEvent =
  | {
      type: 'checkout.completed';
      providerSessionId: string;
      paymentIntentId?: string | null;
      amountTotal?: bigint | null;
    }
  | {
      type: 'checkout.failed';
      providerSessionId: string;
      reason: string;
    }
  | {
      type: 'checkout.expired';
      providerSessionId: string;
    }
  | {
      type: 'unknown';
      provider: string;
      rawType: string;
    };

export interface PaymentGateway {
  readonly provider: string;
  createCheckout(input: CreatePaymentCheckoutInput): Promise<CreatePaymentCheckoutResult>;
  retrieveCheckout(providerSessionId: string): Promise<RetrievedPaymentCheckout>;
  constructWebhookEvent(rawBody: Buffer | undefined, signature: string | undefined): Promise<PaymentWebhookEvent>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

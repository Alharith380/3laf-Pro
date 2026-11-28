export interface Payment {
  id: string;
  partyId: string;
  amountCents: number | string;
  paidAt?: string;
  method?: string;
  reference?: string;
  attachmentId?: string;
  status: string;
  receiptNumber?: string | null;
  note?: string | null;
  createdAt?: string;
}

export interface CheckoutSession {
  id: string;
  shipmentId: string;
  amountCents: number | string;
  currency?: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED' | string;
  url?: string | null;
  dealId?: string | null;
  paymentId?: string | null;
  invoiceId?: string | null;
  failureReason?: string | null;
  expiresAt?: string | null;
  createdAt?: string;
}

export interface Invoice {
  id: string;
  number?: string;
  dealId: string;
  partyId: string;
  amountCents: number | string;
  currency?: string;
  status: 'ISSUED' | 'PAID' | 'VOID' | string;
  issuedAt?: string;
  paidAt?: string | null;
  paymentId?: string | null;
  lineItems?: Array<{ description?: string; shipmentId?: string; amountCents?: string | number; weightKg?: string | number; priceCentsPerTon?: string | number }>;
}

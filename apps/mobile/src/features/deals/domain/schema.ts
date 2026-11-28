import { z } from 'zod';

export const bookDealSchema = z.object({
  shipmentId: z.string().min(1),
  paymentTerms: z.enum(['CASH', 'CREDIT']),
  idempotencyKey: z.string().min(1),
});
export type BookDealDraft = z.infer<typeof bookDealSchema>;

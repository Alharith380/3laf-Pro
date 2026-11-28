import { z } from 'zod';

export const disputeSchema = z.object({
  dealId: z.string().min(1),
  description: z.string().min(10, 'اكتب وصفاً واضحاً للمشكلة'),
  evidenceIds: z.array(z.string()).min(1, 'أضف دليلاً واحداً على الأقل'),
  idempotencyKey: z.string().min(1),
});

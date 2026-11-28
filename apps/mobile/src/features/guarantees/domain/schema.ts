import { z } from 'zod';

export const debtCollectionSchema = z.object({
  guaranteeId: z.string().min(1, 'اختر الكفالة'),
  farmerId: z.string().min(1, 'اختر الفلاح'),
  amountCents: z.number().int().positive('أدخل مبلغاً صحيحاً'),
  proofId: z.string().min(1, 'أرفق إثبات التحويل'),
  idempotencyKey: z.string().min(1),
});

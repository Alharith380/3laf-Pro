import { z } from 'zod';

export const feedRequestSchema = z.object({
  materialId: z.string().min(1, 'اختر المادة'),
  gradeId: z.string().min(1, 'اختر الدرجة'),
  weightKg: z.coerce.number().int().positive('أدخل كمية صحيحة'),
  idempotencyKey: z.string().min(1),
});

export const consignmentSchema = z.object({
  materialId: z.string().min(1, 'اختر المادة'),
  gradeId: z.string().min(1, 'اختر الدرجة'),
  weightKg: z.coerce.number().int().positive('أدخل وزناً صحيحاً'),
  dropPointId: z.string().min(1, 'اختر نقطة الاستلام'),
  idempotencyKey: z.string().min(1),
});

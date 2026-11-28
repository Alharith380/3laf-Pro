import { z } from 'zod';

export const shipmentSchema = z.object({
  materialId: z.string().min(1, 'اختر المادة'),
  gradeId: z.string().min(1, 'اختر الدرجة'),
  expectedWeightKg: z.coerce.number().int().positive('أدخل وزناً صحيحاً'),
  plateNumber: z.string().min(1, 'أدخل رقم اللوحة'),
  driverName: z.string().min(2, 'أدخل اسم السائق'),
  driverPhone: z.string().min(6, 'أدخل رقم هاتف السائق'),
  vehicleNumber: z.string().optional(),
  photoIds: z.array(z.string()).max(3),
  deliveryZone: z.string().min(2, 'أدخل منطقة التسليم'),
  deliveryAddress: z.string().min(2, 'أدخل عنوان التسليم'),
  idempotencyKey: z.string().min(1).optional(),
});
export type ShipmentDraft = z.infer<typeof shipmentSchema>;

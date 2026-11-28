import { z } from "zod";

export const ROLES = ["TRADER", "CRUSHER", "FARMER", "MILK_COLLECTOR", "INVESTOR"] as const;
export type RegisterRole = (typeof ROLES)[number];

export const phoneSchema = z.string()
  .trim()
  .regex(/^(?:\+9665\d{8}|09\d{8})$/, "رقم الهاتف يجب أن يكون بصيغة +9665XXXXXXXX أو 09XXXXXXXX");

export const passwordSchema = z.string()
  .min(8, "كلمة المرور يجب ألا تقل عن 8 أحرف")
  .max(64, "كلمة المرور طويلة جداً")
  .regex(/[a-zA-Z]/, "يجب أن تحتوي كلمة المرور على حرف واحد على الأقل")
  .regex(/\d/, "يجب أن تحتوي كلمة المرور على رقم واحد على الأقل");

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, "أدخل كلمة المرور"),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(3, "الاسم الكامل قصير جداً").max(80, "الاسم طويل جداً"),
  phone: phoneSchema,
  password: passwordSchema,
  role: z.enum(ROLES),
  companyName: z.string().trim().max(100, "اسم المؤسسة طويل جداً").optional(),
  // Investor-only personal data. The backend stores these in InvestorProfile.
  nationalId: z.string().trim().optional(),
  iban: z.string().trim().optional(),
  address: z.string().trim().optional(),
  requestedAmountCents: z.string().trim().optional(),
}).superRefine((value, ctx) => {
  if (value.role !== "INVESTOR") return;
  if (!value.nationalId) {
    ctx.addIssue({ code: "custom", path: ["nationalId"], message: "رقم الهوية أو الإقامة مطلوب" });
  }
  if (!value.iban) {
    ctx.addIssue({ code: "custom", path: ["iban"], message: "رقم الآيبان مطلوب" });
  }
  if (!value.address) {
    ctx.addIssue({ code: "custom", path: ["address"], message: "العنوان مطلوب" });
  }
  const amount = Number(value.requestedAmountCents);
  if (!/^\d+$/.test(value.requestedAmountCents ?? "") || !Number.isSafeInteger(amount) || amount < 5000) {
    ctx.addIssue({ code: "custom", path: ["requestedAmountCents"], message: "أقل مبلغ للاستثمار 50$ (5000 سنت)" });
  }
});

export const otpSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "أدخل الرمز المكوّن من 6 أرقام"),
});

export const resubmitSchema = z.object({
  fullName: z.string().trim().min(3, "الاسم الكامل قصير جداً").max(80),
  phone: phoneSchema,
  companyName: z.string().trim().max(100).optional(),
});

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

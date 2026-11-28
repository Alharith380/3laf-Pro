import { describe, expect, it } from "vitest";
import { fieldErrors, loginSchema, otpSchema, registerSchema } from "./validation";

describe("auth validation", () => {
  it("rejects invalid phone numbers", () => {
    expect(loginSchema.safeParse({ phone: "12345", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ phone: "0911000004", password: "x" }).success).toBe(true);
  });

  it("enforces password strength on registration", () => {
    const base = { fullName: "أحمد علي", phone: "0911000004", role: "TRADER" as const };
    expect(registerSchema.safeParse({ ...base, password: "123456" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "secret123" }).success).toBe(true);
  });

  it("rejects administrative roles in public registration", () => {
    expect(registerSchema.safeParse({
      fullName: "أحمد علي",
      phone: "0911000004",
      password: "secret123",
      role: "OWNER",
    }).success).toBe(false);
  });

  it("requires investor personal data and the 50$ minimum", () => {
    const base = { fullName: "أحمد علي", phone: "0911000004", password: "secret123", role: "INVESTOR" as const };
    expect(registerSchema.safeParse(base).success).toBe(false);
    const low = registerSchema.safeParse({
      ...base, nationalId: "1098765432", iban: "SA0380000000608010167519",
      address: "الرياض", requestedAmountCents: "4999",
    });
    expect(low.success).toBe(false);
    if (!low.success) expect(fieldErrors(low.error)).toHaveProperty("requestedAmountCents");
    const valid = registerSchema.safeParse({
      ...base, nationalId: "1098765432", iban: "SA0380000000608010167519",
      address: "الرياض", requestedAmountCents: "5000",
    });
    expect(valid.success).toBe(true);
  });

  it("accepts only six-digit OTP codes", () => {
    expect(otpSchema.safeParse({ code: "12345" }).success).toBe(false);
    expect(otpSchema.safeParse({ code: "123456" }).success).toBe(true);
    expect(otpSchema.safeParse({ code: "12a456" }).success).toBe(false);
  });

  it("maps the first issue per field", () => {
    const parsed = registerSchema.safeParse({ fullName: "أ", phone: "bad", password: "1", role: "TRADER" });
    if (parsed.success) throw new Error("expected validation failure");
    const errors = fieldErrors(parsed.error);
    expect(Object.keys(errors).sort()).toEqual(["fullName", "password", "phone"]);
  });
});

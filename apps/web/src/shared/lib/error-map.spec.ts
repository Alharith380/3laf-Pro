import { describe, expect, it } from "vitest";
import { resolveError } from "./error-map";

describe("API error map", () => {
  it("uses the contract's literal frozen-account message", () => {
    expect(resolveError("ACCOUNT_FROZEN")).toBe("حسابك مجمّد، يرجى التواصل مع الإدارة");
  });

  it("uses duplicate payment result wording", () => {
    expect(resolveError("DUPLICATE_PAYMENT_RESULT")).toBe("نتيجة الدفع مسجلة مسبقاً لهذا المرجع");
  });

  it("falls back for unknown codes", () => {
    expect(resolveError("UNKNOWN_CODE")).toBe("حدث خطأ غير متوقع");
  });
});

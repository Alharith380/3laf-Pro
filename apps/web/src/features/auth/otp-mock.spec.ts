import { beforeEach, describe, expect, it } from "vitest";
import {
  DEMO_OTP_CODE,
  resendDelaySeconds,
  sendDemoOtp,
  verifyDemoOtp,
} from "./otp-mock";

describe("demo OTP (frontend only)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("accepts the demo code only for the phone it was sent to", () => {
    sendDemoOtp("0911000004");
    expect(verifyDemoOtp("0911000004", DEMO_OTP_CODE).ok).toBe(true);
    // A successful verification consumes the code.
    expect(verifyDemoOtp("0911000004", DEMO_OTP_CODE).ok).toBe(false);
  });

  it("does not accept a code issued for a different phone", () => {
    sendDemoOtp("0911000004");
    expect(verifyDemoOtp("0911000005", DEMO_OTP_CODE).ok).toBe(false);
  });

  it("rejects wrong codes and limits attempts to five", () => {
    sendDemoOtp("0911000004");
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const result = verifyDemoOtp("0911000004", "000000");
      expect(result.ok).toBe(false);
      expect(result.attemptsLeft).toBe(5 - attempt);
    }
    expect(verifyDemoOtp("0911000004", DEMO_OTP_CODE).ok).toBe(false);
  });

  it("enforces a resend cooldown", () => {
    sendDemoOtp("0911000004");
    expect(resendDelaySeconds("0911000004")).toBeGreaterThan(0);
    expect(resendDelaySeconds("0911000005")).toBe(0);
    sendDemoOtp("0911000004");
    expect(verifyDemoOtp("0911000004", DEMO_OTP_CODE).ok).toBe(true);
  });
});

"use client";

/**
 * Demo-only OTP simulation. It never calls a backend endpoint and never sends SMS.
 * Remove this module when the OTP contract is agreed and implemented by the backend.
 */
const STORAGE_KEY = "allaf.demo.otp";
export const DEMO_OTP_CODE = "123456";
const TTL_MS = 5 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

type OtpSession = {
  phone: string;
  code: string;
  sentAt: number;
  expiresAt: number;
  attempts: number;
  resends: number;
};

export function isDemoOtpEnabled() {
  return process.env.NEXT_PUBLIC_MOCK_API === "1";
}

export function sendDemoOtp(phone: string) {
  if (typeof window === "undefined") return;
  const previous = read();
  const now = Date.now();
  const session: OtpSession = {
    phone,
    code: DEMO_OTP_CODE,
    sentAt: now,
    expiresAt: now + TTL_MS,
    attempts: 0,
    resends: previous?.phone === phone ? previous.resends + 1 : 0,
  };
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function verifyDemoOtp(phone: string, code: string): { ok: boolean; message?: string; attemptsLeft?: number } {
  const session = read();
  if (!session || session.phone !== phone) return { ok: false, message: "انتهت صلاحية الرمز، أعد إرساله" };
  if (Date.now() > session.expiresAt) return { ok: false, message: "انتهت صلاحية الرمز، أعد إرساله" };
  if (session.attempts >= MAX_ATTEMPTS) return { ok: false, message: "تجاوزت عدد المحاولات المسموح، أعد إرسال الرمز" };
  if (session.code !== code) {
    const attempts = session.attempts + 1;
    write({ ...session, attempts });
    const left = MAX_ATTEMPTS - attempts;
    return { ok: false, attemptsLeft: left, message: left > 0 ? `رمز غير صحيح، تبقى ${left} محاولة` : "تجاوزت عدد المحاولات المسموح، أعد إرسال الرمز" };
  }
  window.sessionStorage.removeItem(STORAGE_KEY);
  return { ok: true };
}

export function resendDelaySeconds(phone: string): number {
  const session = read();
  if (!session || session.phone !== phone) return 0;
  return Math.max(0, Math.ceil((session.sentAt + RESEND_MS - Date.now()) / 1000));
}

function read(): OtpSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as OtpSession) : null;
  } catch {
    return null;
  }
}

function write(session: OtpSession) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

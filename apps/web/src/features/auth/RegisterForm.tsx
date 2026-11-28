"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import type { RegisterResponse } from "../../lib/auth";
import { errorCode, errorMessage } from "../../shared/lib/api-error";
import { BRAND_NAME } from "../../shared/lib/brand";
import { Alert } from "../../shared/ui/Alert";
import { Button } from "../../shared/ui/Button";
import { Icon } from "../../shared/ui/Icon";
import { LabelledField, PasswordInput, SelectInput, TextInput } from "../../shared/ui/Form";
import { AuthShell } from "./AuthShell";
import { OtpInput } from "./OtpInput";
import styles from "./AuthForms.module.css";
import { DEMO_OTP_CODE, isDemoOtpEnabled, resendDelaySeconds, sendDemoOtp, verifyDemoOtp } from "./otp-mock";
import { fieldErrors, otpSchema, registerSchema, ROLES } from "./validation";

const ROLE_LABELS: Record<string, string> = {
  TRADER: "تاجر",
  CRUSHER: "مجرشة",
  FARMER: "فلاح",
  MILK_COLLECTOR: "حالب",
  INVESTOR: "مستثمر",
};

type Details = {
  fullName: string;
  phone: string;
  password: string;
  role: (typeof ROLES)[number];
  companyName: string;
  nationalId: string;
  iban: string;
  address: string;
  requestedAmountCents: string;
};

export function RegisterForm() {
  const router = useRouter();
  const otpEnabled = isDemoOtpEnabled();
  const [step, setStep] = useState<"details" | "otp" | "done">("details");
  const [details, setDetails] = useState<Details>({
    fullName: "", phone: "", password: "", role: "TRADER", companyName: "",
    nationalId: "", iban: "", address: "", requestedAmountCents: "",
  });
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [loading, setLoading] = useState(false);

  // Resend countdown is derived from the OTP session so a refresh cannot reset it.
  useEffect(() => {
    if (step !== "otp") return;
    const tick = () => setSeconds(resendDelaySeconds(details.phone));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [step, details.phone]);

  function update<K extends keyof Details>(key: K, value: Details[K]) {
    setDetails((current) => ({ ...current, [key]: value }));
  }

  async function register() {
    setLoading(true);
    setServerError("");
    try {
      const payload: Record<string, unknown> = { ...details };
      if (details.role === "INVESTOR") {
        payload.requestedAmountCents = Number(details.requestedAmountCents);
        delete payload.companyName;
      } else {
        delete payload.nationalId;
        delete payload.iban;
        delete payload.address;
        delete payload.requestedAmountCents;
        payload.companyName = details.companyName.trim() || undefined;
      }
      await api.post<RegisterResponse>("/auth/register", payload);
      setStep("done");
    } catch (caught) {
      const error = errorCode(caught);
      if (error === "DUPLICATE_PHONE") {
        setErrors({ phone: "رقم الهاتف مسجّل مسبقاً" });
        setStep("details");
      } else if (error === "VALIDATION_ERROR") {
        setStep("details");
      }
      setServerError(errorMessage(caught, "تعذر إرسال طلب التسجيل"));
    } finally {
      setLoading(false);
    }
  }

  function submitDetails(event: FormEvent) {
    event.preventDefault();
    setServerError("");
    const parsed = registerSchema.safeParse(details);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    if (!otpEnabled) {
      void register();
      return;
    }
    sendDemoOtp(details.phone);
    setCode("");
    setStep("otp");
  }

  function submitOtp(event: FormEvent) {
    event.preventDefault();
    setServerError("");
    const parsed = otpSchema.safeParse({ code });
    if (!parsed.success) {
      setErrors({ code: parsed.error.issues[0]?.message ?? "رمز غير صالح" });
      return;
    }
    const result = verifyDemoOtp(details.phone, code);
    if (!result.ok) {
      setErrors({ code: result.message ?? "رمز غير صالح" });
      return;
    }
    setErrors({});
    void register();
  }

  function resend() {
    sendDemoOtp(details.phone);
    setCode("");
    setErrors({});
    setServerError("");
  }

  if (step === "done") {
    return (
      <AuthShell
        title="تم إرسال الطلب"
        subtitle={details.role === "INVESTOR"
          ? "طلبك بانتظار مراجعة مدير المكتب وتأكيد استلام المبلغ."
          : "طلبك بانتظار موافقة مدير المكتب."}
        footer={<span>{BRAND_NAME} © 2026</span>}
      >
        <div className={styles.success}>
          <span className={styles.successIcon}><Icon name="check" size={28} /></span>
          <h3>سنراجع بياناتك قريباً</h3>
          <p>تم تأكيد رقم هاتفك، وأُرسل طلبك إلى الإدارة وسيصلك تنبيه داخل المنصة بعد الاعتماد.</p>
          <Button fullWidth size="lg" onClick={() => router.push("/login")}>الانتقال لتسجيل الدخول</Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="طلب انضمام"
      subtitle={step === "otp" ? "أدخل رمز التحقق المرسل إلى هاتفك لإتمام الطلب." : "أنشئ حسابك بخطوات بسيطة وآمنة."}
      onBack={() => { if (step === "otp") { setStep("details"); setErrors({}); } else router.push("/login"); }}
      footer={<><span>{BRAND_NAME} © 2026</span><button type="button" className="auth-link" onClick={() => router.push("/login")}>لديك حساب؟ سجّل الدخول</button></>}
    >
      <div className={styles.stepper} aria-label="خطوات التسجيل">
        <span className={`${styles.step} ${styles.active}`} />
        <span className={`${styles.step} ${step === "otp" ? styles.active : ""}`} />
      </div>

      {step === "details" ? (
        <form className={styles.form} onSubmit={submitDetails} noValidate>
          <LabelledField label="الاسم الكامل" required error={errors.fullName}>
            {(id, describedBy) => <TextInput id={id} value={details.fullName} onChange={(e) => update("fullName", e.target.value)} autoComplete="name" invalid={!!errors.fullName} aria-describedby={describedBy} />}
          </LabelledField>
          <LabelledField label="رقم الهاتف" required error={errors.phone} hint="يُستخدم للتحقق وللتواصل من قبل الإدارة">
            {(id, describedBy) => <TextInput id={id} value={details.phone} onChange={(e) => update("phone", e.target.value)} inputMode="tel" autoComplete="tel" placeholder="+9665XXXXXXXX" invalid={!!errors.phone} aria-describedby={describedBy} />}
          </LabelledField>
          <div className={styles.row}>
            <LabelledField label="نوع الحساب" required>
              {(id) => (
                <SelectInput id={id} value={details.role} onChange={(e) => update("role", e.target.value as Details["role"])}>
                  {ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
                </SelectInput>
              )}
            </LabelledField>
            <LabelledField label="المؤسسة" optional error={errors.companyName}>
              {(id, describedBy) => <TextInput id={id} value={details.companyName} onChange={(e) => update("companyName", e.target.value)} autoComplete="organization" invalid={!!errors.companyName} aria-describedby={describedBy} />}
            </LabelledField>
          </div>
          {details.role === "INVESTOR" && (
            <>
              <LabelledField label="رقم الهوية / الإقامة" required error={errors.nationalId}>
                {(id, describedBy) => <TextInput id={id} value={details.nationalId} onChange={(e) => update("nationalId", e.target.value)} invalid={!!errors.nationalId} aria-describedby={describedBy} />}
              </LabelledField>
              <LabelledField label="رقم الآيبان" required error={errors.iban} hint="يُستخدم لتحويل الأرباح الشهرية">
                {(id, describedBy) => <TextInput id={id} value={details.iban} onChange={(e) => update("iban", e.target.value)} dir="ltr" invalid={!!errors.iban} aria-describedby={describedBy} />}
              </LabelledField>
              <LabelledField label="العنوان" required error={errors.address}>
                {(id, describedBy) => <TextInput id={id} value={details.address} onChange={(e) => update("address", e.target.value)} invalid={!!errors.address} aria-describedby={describedBy} />}
              </LabelledField>
              <LabelledField label="مبلغ الاستثمار (بالسنتات)" required error={errors.requestedAmountCents} hint="الحد الأدنى 5000 سنت = 50$">
                {(id, describedBy) => <TextInput id={id} value={details.requestedAmountCents} onChange={(e) => update("requestedAmountCents", e.target.value)} inputMode="numeric" placeholder="5000" invalid={!!errors.requestedAmountCents} aria-describedby={describedBy} />}
              </LabelledField>
            </>
          )}
          <LabelledField label="كلمة المرور" required error={errors.password} hint="8 أحرف على الأقل، تحتوي حرفاً ورقماً">
            {(id, describedBy) => <PasswordInput id={id} value={details.password} onChange={(e) => update("password", e.target.value)} autoComplete="new-password" showStrength invalid={!!errors.password} aria-describedby={describedBy} />}
          </LabelledField>
          {serverError && <Alert tone="danger">{serverError}</Alert>}
          <Button type="submit" size="lg" fullWidth loading={loading}>متابعة إلى التحقق</Button>
        </form>
      ) : (
        <form className={styles.form} onSubmit={submitOtp} noValidate>
          <Alert tone="info" title="تحقق تجريبي">
            هذه الخطوة محاكاة داخل الواجهة فقط حتى يُعتمد عقد OTP مع الباك. لا تُرسل رسالة SMS.
          </Alert>
          {otpEnabled && (
            <div className={styles.codeBox}>رمز التجربة: <b>{DEMO_OTP_CODE}</b></div>
          )}
          <LabelledField label="رمز التحقق" required error={errors.code} hint="6 أرقام — صالح لمدة 5 دقائق">
            {(id) => (
              <div id={id}>
                <OtpInput value={code} onChange={(value) => { setCode(value); setErrors({}); }} invalid={!!errors.code} />
              </div>
            )}
          </LabelledField>
          <div className={styles.actions}>
            <Button type="submit" size="lg" fullWidth loading={loading}>تأكيد وإرسال الطلب</Button>
            <button type="button" className={styles.mutedLink} onClick={resend} disabled={seconds > 0}>
              {seconds > 0 ? `إعادة إرسال الرمز بعد ${seconds} ثانية` : "إعادة إرسال الرمز"}
            </button>
          </div>
          {serverError && <Alert tone="danger">{serverError}</Alert>}
        </form>
      )}
    </AuthShell>
  );
}

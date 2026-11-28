"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "../../lib/api";
import type { MeResponse, ResubmitResponse } from "../../lib/auth";
import { errorMessage } from "../../shared/lib/api-error";
import { BRAND_NAME } from "../../shared/lib/brand";
import { Alert } from "../../shared/ui/Alert";
import { Button } from "../../shared/ui/Button";
import { Icon } from "../../shared/ui/Icon";
import { LabelledField, TextInput } from "../../shared/ui/Form";
import { AuthShell } from "./AuthShell";
import styles from "./AuthForms.module.css";
import { fieldErrors, resubmitSchema } from "./validation";

export function ResubmitForm() {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    api.get<MeResponse>("/auth/me").then((me) => {
      if (!active) return;
      setFullName(me.fullName ?? "");
      setPhone(me.phone ?? "");
      setCompanyName(me.companyName ?? "");
      setReason(me.rejectionReason ?? "لم يُذكر سبب الرفض من الإدارة");
    }).catch((caught) => {
      if (!active) return;
      if (caught instanceof ApiError && caught.status === 401) router.replace("/login");
      else setServerError(errorMessage(caught, "تعذر تحميل بيانات الحساب"));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setServerError("");
    const parsed = resubmitSchema.safeParse({ fullName, phone, companyName });
    if (!parsed.success) { setErrors(fieldErrors(parsed.error)); return; }
    setErrors({});
    setSubmitting(true);
    try {
      await api.post<ResubmitResponse>("/auth/resubmit", {
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        companyName: parsed.data.companyName?.trim() || undefined,
      });
      setDone(true);
    } catch (caught) {
      setServerError(errorMessage(caught, "تعذر إعادة إرسال الطلب"));
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <AuthShell title="أُعيد إرسال طلبك" subtitle="طلبك بانتظار مراجعة مدير المكتب مجدداً." footer={<span>{BRAND_NAME} © 2026</span>}>
        <div className={styles.success}>
          <span className={styles.successIcon}><Icon name="check" size={28} /></span>
          <h3>تم استلام بياناتك المعدّلة</h3>
          <p>لا تُفتح بقية شاشات المنصة قبل اعتماد الحساب من الإدارة.</p>
          <Button fullWidth size="lg" onClick={() => router.push("/account-pending")}>عرض حالة الطلب</Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="تصحيح بيانات الهوية"
      subtitle="هذه هي الشاشة الوحيدة المتاحة للحساب المرفوض، ويمكن تعديل بيانات الهوية فقط."
      footer={<button type="button" className="auth-link" onClick={() => router.push("/login")}>تسجيل الخروج والعودة</button>}
    >
      <Alert tone="danger" title="سبب الرفض">
        {loading ? "جارٍ تحميل سبب الرفض..." : reason}
      </Alert>
      <form className={styles.form} onSubmit={submit} noValidate>
        <LabelledField label="الاسم الكامل" required error={errors.fullName}>
          {(id, describedBy) => <TextInput id={id} value={fullName} onChange={(e) => setFullName(e.target.value)} invalid={!!errors.fullName} aria-describedby={describedBy} />}
        </LabelledField>
        <LabelledField label="رقم الهاتف" required error={errors.phone}>
          {(id, describedBy) => <TextInput id={id} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" invalid={!!errors.phone} aria-describedby={describedBy} />}
        </LabelledField>
        <LabelledField label="اسم المؤسسة" optional error={errors.companyName}>
          {(id, describedBy) => <TextInput id={id} value={companyName} onChange={(e) => setCompanyName(e.target.value)} invalid={!!errors.companyName} aria-describedby={describedBy} />}
        </LabelledField>
        {serverError && <Alert tone="danger">{serverError}</Alert>}
        <Button type="submit" size="lg" fullWidth loading={submitting || loading}>إعادة الإرسال إلى الإدارة</Button>
      </form>
    </AuthShell>
  );
}

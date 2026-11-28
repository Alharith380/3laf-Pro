"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { api } from "../../lib/api";
import type { LoginResponse } from "../../lib/auth";
import { errorCode, errorMessage } from "../../shared/lib/api-error";
import { BRAND_NAME } from "../../shared/lib/brand";
import { Alert } from "../../shared/ui/Alert";
import { Button } from "../../shared/ui/Button";
import { LabelledField, PasswordInput, TextInput } from "../../shared/ui/Form";
import { AuthShell } from "./AuthShell";
import styles from "./AuthForms.module.css";
import { ADMIN_DEMO_ACCOUNTS, DEMO_PASSWORD, FIELD_DEMO_ACCOUNTS } from "./demo-accounts";
import { loginSchema, fieldErrors } from "./validation";
import { landingRoute, saveSession } from "./session";

export function LoginForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const [adminPhone, setAdminPhone] = useState(ADMIN_DEMO_ACCOUNTS[0].phone);

  function fillDemo(demoPhone: string) {
    setPhone(demoPhone);
    setPassword(DEMO_PASSWORD);
    setErrors({});
    setServerError("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setServerError("");
    const parsed = loginSchema.safeParse({ phone, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const result = await api.post<LoginResponse>("/auth/login", parsed.data);
      saveSession(result.token, result.user);
      router.replace(landingRoute(result.user));
    } catch (caught) {
      const code = errorCode(caught);
      if (code === "ACCOUNT_PENDING") { router.replace("/account-pending"); return; }
      if (code === "ACCOUNT_FROZEN") { router.replace("/account-frozen"); return; }
      setServerError(errorMessage(caught, "تعذر تسجيل الدخول، حاول مرة أخرى"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="تسجيل الدخول"
      subtitle="أدخل رقم هاتفك وكلمة المرور للوصول إلى مساحتك."
      footer={<><span>{BRAND_NAME} © 2026</span><button type="button" className="auth-link" onClick={() => router.push("/register")}>طلب انضمام جديد</button></>}
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        <LabelledField label="رقم الهاتف" required error={errors.phone} hint="مثال: +966500000011">
          {(id, describedBy) => (
            <TextInput
              id={id}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="tel"
              autoComplete="username"
              placeholder="+9665XXXXXXXX"
              invalid={!!errors.phone}
              aria-describedby={describedBy}
            />
          )}
        </LabelledField>
        <LabelledField label="كلمة المرور" required error={errors.password}>
          {(id, describedBy) => (
            <PasswordInput
              id={id}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
              invalid={!!errors.password}
              aria-describedby={describedBy}
            />
          )}
        </LabelledField>
        {serverError && <Alert tone="danger">{serverError}</Alert>}
        <div className={styles.actions}>
          <Button type="submit" size="lg" fullWidth loading={loading}>دخول</Button>
        </div>
        <div className={styles.divider}>حسابات تجريبية · 6 بطاقات</div>
        <div className={styles.demo}>
          <span className={styles.demoTitle}>اضغط لملء البيانات · كلمة المرور {DEMO_PASSWORD}</span>
          <div className={styles.demoList}>
            <div className={`${styles.demoCard} ${styles.demoCardWide}`}>
              <span className={styles.demoCardTitle}>الإدارة <small>3 أدوار</small></span>
              <select
                className={styles.demoSelect}
                aria-label="اختر دور الإدارة"
                value={adminPhone}
                onChange={(event) => setAdminPhone(event.target.value)}
              >
                {ADMIN_DEMO_ACCOUNTS.map((account) => (
                  <option key={account.role} value={account.phone}>{account.label} — {account.phone}</option>
                ))}
              </select>
              <small className={styles.demoCardHint}>
                {ADMIN_DEMO_ACCOUNTS.find((account) => account.phone === adminPhone)?.description}
              </small>
              <button type="button" className={styles.demoFill} onClick={() => fillDemo(adminPhone)}>ملء بيانات الإدارة</button>
            </div>
            {FIELD_DEMO_ACCOUNTS.map((account) => (
              <div className={styles.demoCard} key={account.role}>
                <span className={styles.demoCardTitle}>{account.label} <small>{account.role}</small></span>
                <small className={styles.demoCardHint}>{account.description}</small>
                <button type="button" className={styles.demoFill} onClick={() => fillDemo(account.phone)}>
                  {account.phone}
                </button>
              </div>
            ))}
          </div>
        </div>
      </form>
    </AuthShell>
  );
}

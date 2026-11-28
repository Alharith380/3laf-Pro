"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import type { LoginUser } from "../../lib/auth";
import { cacheUser, cachedUser, isAdminRole } from "../../shared/lib/session";
import { errorMessage } from "../../shared/lib/api-error";
import { AdminShell, PortalShell } from "../../shared/shell";
import { Icon, Status } from "../../shared/ui";

const PROFILE_HEADING = {
  title: "الملف الشخصي",
  subtitle: "إدارة بيانات حسابك وكلمة المرور من صفحة واحدة.",
};
const PROFILE_BREADCRUMB = "الملف الشخصي";

/** Profile is a full page inside whichever shell matches the signed-in role. */
export function AccountPage() {
  // Keep SSR and first client render identical; cache is read after mount.
  const [user, setUser] = useState<LoginUser | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setUser(cachedUser());
    api.get<LoginUser>("/auth/me").then((data) => {
      cacheUser(data);
      setUser(data);
      setFullName(data.fullName ?? "");
      setPhone(data.phone ?? "");
      setCompanyName(data.companyName ?? "");
    }).catch((caught) => setError(errorMessage(caught, "تعذر تحميل الملف")));
  }, []);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      // The API returns only the editable identity fields; keep role/status from the cached session.
      const data = await api.patch<Partial<LoginUser>>("/auth/me", { fullName, companyName });
      const next = { ...(user ?? {}), ...data } as LoginUser;
      cacheUser(next);
      setUser(next);
      setMessage("تم حفظ بيانات الملف الشخصي");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : errorMessage(caught, "تعذر حفظ الملف"));
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      await api.post("/auth/change-password", { currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setMessage("تم تغيير كلمة المرور");
    } catch (caught) {
      setError(errorMessage(caught, "تعذر تغيير كلمة المرور"));
    }
  }

  const shellProps = { heading: PROFILE_HEADING, breadcrumbTitle: PROFILE_BREADCRUMB };

  const content = (
    <div className="account-page">
      <section className="panel account-hero">
        <span className="account-avatar"><Icon name="user" size={30} /></span>
        <div className="account-identity">
          <span>حسابك على المنصة</span>
          <h2>{user?.fullName ?? "جارٍ تحميل البيانات..."}</h2>
          <div className="account-meta">
            <span dir="ltr">{user?.phone ?? "—"}</span>
            {user?.companyName && <span>{user.companyName}</span>}
            <span className="account-chip">{user?.role ?? "—"}</span>
            <Status value={user?.status} />
          </div>
        </div>
      </section>

      {error && <div className="auth-error" role="alert">{error}</div>}
      {message && <div className="auth-success" role="status">{message}</div>}

      <div className="account-grid">
        <section className="panel">
          <div className="panel-title">
            <h2>البيانات الشخصية</h2>
            <small>تُستخدم هذه البيانات في عمليات المنصة.</small>
          </div>
          <form onSubmit={saveProfile} className="account-form">
            <label>الاسم الكامل
              <input value={fullName} onChange={(event) => setFullName(event.target.value)} autoComplete="name" required />
            </label>
            <label>رقم الهاتف
              <input value={phone} readOnly inputMode="tel" dir="ltr" autoComplete="tel" />
            </label>
            <p className="account-hint">رقم الهاتف معرّف الدخول ولا يُعدّل هنا؛ يُراجع مع الإدارة.</p>
            <label>اسم الشركة أو المؤسسة
              <input value={companyName} onChange={(event) => setCompanyName(event.target.value)} autoComplete="organization" />
            </label>
            <button className="primary" type="submit">حفظ البيانات</button>
          </form>
        </section>

        <section className="panel">
          <div className="panel-title"><h2>تغيير كلمة المرور</h2></div>
          <form onSubmit={changePassword} className="account-form">
            <label>كلمة المرور الحالية
              <input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" required />
            </label>
            <label>كلمة المرور الجديدة
              <input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={6} autoComplete="new-password" required />
            </label>
            <button className="primary" type="submit">تغيير كلمة المرور</button>
          </form>
          <p className="account-hint">اختر كلمة مرور لا تقل عن ستة أحرف، ولا تشاركها مع أي طرف آخر.</p>
        </section>
      </div>
    </div>
  );

  return isAdminRole(user?.role)
    ? <AdminShell user={user} {...shellProps}>{content}</AdminShell>
    : <PortalShell user={user} {...shellProps}>{content}</PortalShell>;
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import type { LoginUser } from "../../lib/auth";
import { Icon } from "../../shared/ui/Icon";
import { AdminPageHeading as PageHeading, AdminStatus as Status } from "../../shared/ui/admin-parts";
import { DataTable } from "../../shared/ui/Surface";
import { PAGES as pages } from "../../shared/shell/admin-page-details";
import { can, visibleUserRoles } from "../../shared/lib/permissions";

type UserRecord = LoginUser & {
  id: string;
  companyName?: string;
  updatedAt?: string;
};

export function UsersAdmin({ notify, viewerRole = "" }: { notify: (message: string) => void; viewerRole?: string }) {
  const canCreate = can(viewerRole, "create-user");
  const canApprove = can(viewerRole, "approve-user");
  const canReject = can(viewerRole, "reject-user");
  const canSetStatus = can(viewerRole, "set-user-status");
  const canReset = can(viewerRole, "reset-password");
  const canActivity = can(viewerRole, "view-user-activity");
  const allowedRoles = visibleUserRoles(viewerRole);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [dialog, setDialog] = useState<"create" | "edit" | "reject" | "reset" | "status" | null>(null);
  const [selected, setSelected] = useState<UserRecord | null>(null);
  const [form, setForm] = useState({ fullName: "", phone: "", password: "", role: "TRADER", companyName: "", reason: "", status: "ACTIVE" });
  const [activity, setActivity] = useState<{ user: UserRecord; rows: Record<string, unknown>[] } | null>(null);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams();
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    if (query) params.set("q", query);
    try {
      const data = await api.get<unknown>(`/users${params.size ? `?${params.toString()}` : ""}`);
      setUsers(Array.isArray(data) ? data as UserRecord[] : []);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل المستخدمين");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function openCreate() {
    setSelected(null);
    setForm({ fullName: "", phone: "", password: "", role: "TRADER", companyName: "", reason: "", status: "ACTIVE" });
    setDialog("create");
  }

  function openEdit(user: UserRecord) {
    setSelected(user);
    setForm({ ...form, fullName: user.fullName, phone: user.phone ?? "", companyName: user.companyName ?? "" });
    setDialog("edit");
  }

  async function submitDialog(event: FormEvent) {
    event.preventDefault();
    try {
      if (dialog === "create") {
        await api.post<UserRecord>("/users", { fullName: form.fullName, phone: form.phone, password: form.password, role: form.role, companyName: form.companyName || undefined });
        notify("تمت إضافة المستخدم");
      } else if (dialog === "edit" && selected) {
        await api.patch<UserRecord>(`/users/${selected.id}`, { fullName: form.fullName, phone: form.phone, companyName: form.companyName || undefined });
        notify("تم تعديل المستخدم");
      } else if (dialog === "reject" && selected) {
        await api.post(`/users/${selected.id}/reject`, { reason: form.reason });
        notify("تم رفض الطلب");
      } else if (dialog === "reset" && selected) {
        await api.post(`/users/${selected.id}/reset-password`, { password: form.password, reason: form.reason });
        notify("تمت إعادة تعيين كلمة المرور");
      } else if (dialog === "status" && selected) {
        await api.patch(`/users/${selected.id}/status`, { status: form.status, reason: form.reason });
        notify("تم تحديث حالة الحساب");
      }
      setDialog(null);
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تنفيذ العملية");
    }
  }

  async function openActivity(user: UserRecord) {
    try {
      const data = await api.get<unknown>(`/users/${user.id}/activity`);
      setActivity({ user, rows: Array.isArray(data) ? data as Record<string, unknown>[] : [] });
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل نشاط المستخدم");
    }
  }

  async function approve(user: UserRecord) {
    try {
      await api.post(`/users/${user.id}/approve`, {});
      notify("تم اعتماد الحساب");
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر اعتماد الحساب");
    }
  }

  const rows = users
    .filter((user) => allowedRoles.includes(user.role))
    .filter((user) => `${user.fullName} ${user.phone ?? ""}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      <PageHeading page={{
        ...pages.users,
        subtitle: viewerRole === "FINANCE_MANAGER"
          ? "حسابات الأطراف الميدانية فقط — لا تظهر حسابات المكتب للمدير المالي."
          : pages.users.subtitle,
      }} />
      <section className="panel table-panel">
        <div className="panel-title"><h2>حسابات المنصة</h2>{canCreate && <button className="primary" onClick={openCreate}>＋ إضافة مستخدم</button>}</div>
        <div className="filters users-filters">
          <label><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث بالاسم أو رقم الهاتف" /></label>
          <select value={role} onChange={(event) => setRole(event.target.value)}><option value="">جميع الأدوار</option>{allowedRoles.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">جميع الحالات</option>{["PENDING","ACTIVE","FROZEN","REJECTED"].map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <button onClick={load} disabled={loading}>{loading ? "جارٍ التحميل..." : "تطبيق الفلاتر"}</button>
        </div>
        <DataTable headers={["المستخدم", "رقم الهاتف", "الدور", "الحالة", "الإجراء"]}>
          {rows.map((user) => (
              <tr key={user.id}>
                <td><b>{user.fullName}</b></td><td>{user.phone ?? "—"}</td><td>{user.role}</td><td><Status>{user.status}</Status></td>
                <td className="user-actions">
                  {canCreate && <button className="link" onClick={() => openEdit(user)}>تعديل</button>}
                  {canApprove && user.status === "PENDING" && <button className="link" onClick={() => approve(user)}>اعتماد</button>}
                  {canReject && user.status === "PENDING" && <button className="link danger-link" onClick={() => { setSelected(user); setForm({ ...form, reason: "" }); setDialog("reject"); }}>رفض</button>}
                  {canSetStatus && user.status !== "PENDING" && <button className="link" onClick={() => { setSelected(user); setForm({ ...form, status: user.status === "FROZEN" ? "ACTIVE" : "FROZEN", reason: "" }); setDialog("status"); }}>{user.status === "FROZEN" ? "إلغاء التجميد" : "تجميد"}</button>}
                  {canReset && <button className="link" onClick={() => { setSelected(user); setForm({ ...form, password: "", reason: "" }); setDialog("reset"); }}>إعادة كلمة المرور</button>}
                  {canActivity && <button className="link" onClick={() => void openActivity(user)}>النشاط</button>}
                </td>
              </tr>
          ))}
        </DataTable>
        {!rows.length && <div className="empty">لا توجد نتائج مطابقة</div>}
      </section>

      {dialog && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="dialog" onSubmit={submitDialog}>
            <div className="dialog-title"><h2>{dialog === "create" ? "إضافة مستخدم" : dialog === "edit" ? "تعديل مستخدم" : dialog === "reject" ? "رفض طلب" : dialog === "reset" ? "إعادة تعيين كلمة المرور" : "تغيير حالة الحساب"}</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
            {(dialog === "create" || dialog === "edit") && (
              <>
                <label>الاسم الكامل<input value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required /></label>
                <label>رقم الهاتف<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} required /></label>
                <label>اسم الشركة أو المؤسسة<input value={form.companyName} onChange={(event) => setForm({ ...form, companyName: event.target.value })} /></label>
                {dialog === "create" && <><label>الدور<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>{allowedRoles.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label>كلمة المرور<input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength={6} required /></label></>}
              </>
            )}
            {(dialog === "reject" || dialog === "reset" || dialog === "status") && <label>السبب أو ملاحظة مكتوبة<textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} required /></label>}
            {dialog === "reset" && <label>كلمة المرور الجديدة<input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} minLength={6} required /></label>}
            {dialog === "status" && <label>الحالة<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="ACTIVE">ACTIVE</option><option value="FROZEN">FROZEN</option></select></label>}
            <button className="primary" type="submit">حفظ العملية</button>
          </form>
        </div>
      )}

      {activity && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActivity(null); }}>
          <div className="dialog">
            <div className="dialog-title"><h2>نشاط {activity.user.fullName}</h2><button type="button" className="link" onClick={() => setActivity(null)}>إغلاق</button></div>
            {activity.rows.length ? (
              <DataTable headers={["العملية", "المنفّذ", "التوقيت"]}>
                {activity.rows.map((row, index) => (
                    <tr key={String(row.id ?? index)}>
                      <td><b>{String(row.action ?? "—")}</b></td>
                      <td>{String(row.actorRole ?? "—")}</td>
                      <td dir="ltr">{String(row.at ?? "—")}</td>
                    </tr>
                ))}
              </DataTable>
            ) : <div className="empty">لا توجد عمليات مسجلة لهذا الحساب</div>}
          </div>
        </div>
      )}
    </>
  );
}

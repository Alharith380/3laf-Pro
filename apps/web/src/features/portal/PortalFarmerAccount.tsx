"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, errorMessage, fieldLabel, fieldValue, PortalPanel, usePortalList, type ApiRow } from "./portal-ui";

export default function PortalFarmerAccount({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  // The backend resolves the FARMER user to their farmer record; no id is sent from the browser.
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/farmers/me/account");
  const [materials, setMaterials] = useState<ApiRow[]>([]);
  const [dialog, setDialog] = useState(false);
  const [form, setForm] = useState({ materialId: "", gradeId: "", weightKg: "" });
  const account = rows[0];
  const grades = materials.find((item) => String(item.id) === form.materialId)?.grades as ApiRow[] | undefined;

  useEffect(() => {
    api.get<ApiRow[]>("/materials").then(setMaterials).catch(() => setMaterials([]));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post("/farmers/feed-requests", {
        materialId: form.materialId, gradeId: form.gradeId, weightKg: Number(form.weightKg),
      });
      notify("تم إرسال طلب الأعلاف وضمّه إلى الطلبات المجمّعة");
      setDialog(false);
      setForm({ materialId: "", gradeId: "", weightKg: "" });
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر إرسال طلب الأعلاف")); }
  }

  return (
    <>
      <PortalPanel title="حسابي كفلاح" note="الرصيد السالب يظهر كما هو؛ يُخصم الدين المستحق عند التسوية."
        action={portalCan(role, "feed-request") && <button className="primary" onClick={() => setDialog(true)}>＋ طلب أعلاف</button>}>
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الحساب...</div> : !account ? (
          <div className="empty">لا يوجد سجل فلاح مرتبط بحسابك</div>
        ) : (
          <div className="statement-cards">
            {Object.entries(account).map(([field, value]) => (
              <div className="stat" key={field}>
                <span>{fieldLabel(field)}</span>
                <strong className={field === "balanceCents" && typeof value === "number" && value < 0 ? "negative-balance" : ""}>
                  {fieldValue(field, value)}
                </strong>
              </div>
            ))}
          </div>
        )}
      </PortalPanel>
      {account && typeof account.balanceCents === "number" && (
        <div className="auth-warning">رصيدك الحالي: {formatMoneyCents(account.balanceCents)}</div>
      )}
      {dialog && (
        <ActionDialog title="طلب أعلاف جديد" onClose={() => setDialog(false)} onSubmit={submit} submitLabel="إرسال الطلب">
          <label>المادة<select value={form.materialId} onChange={(event) => setForm({ ...form, materialId: event.target.value, gradeId: "" })} required>
            <option value="">اختر المادة</option>{materials.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.name)}</option>)}
          </select></label>
          <label>الدرجة<select value={form.gradeId} onChange={(event) => setForm({ ...form, gradeId: event.target.value })} required>
            <option value="">اختر الدرجة</option>{(grades ?? []).map((grade) => <option key={String(grade.id)} value={String(grade.id)}>{String(grade.name)}</option>)}
          </select></label>
          <label>الوزن بالكيلوغرام<input value={form.weightKg} onChange={(event) => setForm({ ...form, weightKg: event.target.value })} inputMode="numeric" required /></label>
        </ActionDialog>
      )}
    </>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, DetailDialog, errorMessage, PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";

export default function PortalConsignments({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/consignments");
  const [materials, setMaterials] = useState<ApiRow[]>([]);
  const [dialog, setDialog] = useState(false);
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const [form, setForm] = useState({ materialId: "", gradeId: "", weightKg: "", dropPointId: "" });

  useEffect(() => {
    api.get<ApiRow[]>("/materials").then(setMaterials).catch(() => setMaterials([]));
  }, []);

  const grades = materials.find((item) => String(item.id) === form.materialId)?.grades as ApiRow[] | undefined;

  async function openDetail(row: ApiRow) {
    try { setDetail(await api.get<ApiRow>(`/consignments/${row.id}`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل تفاصيل الأمانة")); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post("/consignments", {
        materialId: form.materialId,
        gradeId: form.gradeId,
        weightKg: Number(form.weightKg),
        ...(form.dropPointId ? { dropPointId: form.dropPointId } : {}),
      });
      notify("تم استلام المحصول بالأمانة — لا توجد سلفة على الأمانة");
      setDialog(false);
      setForm({ materialId: "", gradeId: "", weightKg: "", dropPointId: "" });
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر تسجيل الأمانة")); }
  }

  return (
    <>
      <PortalPanel title="الأمانة" note="تُسلَّم الأمانة للإدارة لعرضها للبيع؛ الصافي يُردّ بعد خصم العمولة والدين."
        action={portalCan(role, "create-consignment") && <button className="primary" onClick={() => setDialog(true)}>＋ تسليم محصول</button>}>
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الأمانات...</div> : (
          <PortalTableRows rows={rows} columns={["id", "status", "materialId", "weightKg", "priceCents", "receivedAt"]}
            actions={(row) => <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل الأمانة" record={detail} onClose={() => setDetail(null)} />
      {dialog && (
        <ActionDialog title="تسليم محصول بالأمانة" onClose={() => setDialog(false)} onSubmit={submit} submitLabel="تأكيد التسليم">
          <div className="auth-warning">لا تُصرف سلفة على الأمانة؛ يُحدَّث رصيدك بعد التسوية الفعلية للبيع.</div>
          <label>المادة<select value={form.materialId} onChange={(event) => setForm({ ...form, materialId: event.target.value, gradeId: "" })} required>
            <option value="">اختر المادة</option>{materials.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.name)}</option>)}
          </select></label>
          <label>الدرجة<select value={form.gradeId} onChange={(event) => setForm({ ...form, gradeId: event.target.value })} required>
            <option value="">اختر الدرجة</option>{(grades ?? []).map((grade) => <option key={String(grade.id)} value={String(grade.id)}>{String(grade.name)}</option>)}
          </select></label>
          <label>الوزن بالكيلوغرام<input value={form.weightKg} onChange={(event) => setForm({ ...form, weightKg: event.target.value })} inputMode="numeric" required /></label>
          <label>معرّف نقطة الاستلام (اختياري)<input value={form.dropPointId} onChange={(event) => setForm({ ...form, dropPointId: event.target.value })} /></label>
        </ActionDialog>
      )}
    </>
  );
}

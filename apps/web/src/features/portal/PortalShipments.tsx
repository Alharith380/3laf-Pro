"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, DetailDialog, errorMessage, PortalPanel, PortalTableRows, uploadEvidence, usePortalList, type ApiRow } from "./portal-ui";

type ShipmentForm = {
  materialId: string; gradeId: string; expectedWeightKg: string; plateNumber: string;
  driverName: string; driverPhone: string; deliveryZone: string; deliveryAddress: string;
};
const emptyForm: ShipmentForm = {
  materialId: "", gradeId: "", expectedWeightKg: "", plateNumber: "",
  driverName: "", driverPhone: "", deliveryZone: "", deliveryAddress: "",
};

export default function PortalShipments({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/shipments");
  const [materials, setMaterials] = useState<ApiRow[]>([]);
  const [dialog, setDialog] = useState<"create" | "edit" | "cancel" | null>(null);
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const [selected, setSelected] = useState<ApiRow | null>(null);
  const [form, setForm] = useState<ShipmentForm>(emptyForm);
  const [reason, setReason] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);

  useEffect(() => {
    api.get<ApiRow[]>("/materials").then(setMaterials).catch(() => setMaterials([]));
  }, []);

  const grades = materials.find((item) => String(item.id) === form.materialId)?.grades as ApiRow[] | undefined;

  function openForm(row?: ApiRow) {
    setSelected(row ?? null);
    setForm(row ? {
      materialId: String((row.material as ApiRow | undefined)?.id ?? row.materialId ?? ""),
      gradeId: String(row.gradeId ?? ""),
      expectedWeightKg: String(row.expectedWeightKg ?? ""),
      plateNumber: String((row.vehicle as ApiRow | undefined)?.plateNumber ?? ""),
      driverName: String((row.vehicle as ApiRow | undefined)?.driverName ?? ""),
      driverPhone: "", deliveryZone: String(row.deliveryZone ?? ""),
      deliveryAddress: String(row.deliveryAddress ?? ""),
    } : emptyForm);
    setPhoto(null);
    setDialog(row ? "edit" : "create");
  }

  async function submitForm(event: FormEvent) {
    event.preventDefault();
    try {
      const body: ApiRow = {
        materialId: form.materialId,
        gradeId: form.gradeId,
        expectedWeightKg: Number(form.expectedWeightKg),
        plateNumber: form.plateNumber,
        ...(form.driverName ? { driverName: form.driverName } : {}),
        ...(form.driverPhone ? { driverPhone: form.driverPhone } : {}),
        ...(form.deliveryZone ? { deliveryZone: form.deliveryZone } : {}),
        ...(form.deliveryAddress ? { deliveryAddress: form.deliveryAddress } : {}),
      };
      if (photo) body.photoIds = [(await uploadEvidence(photo)).id];
      if (dialog === "create") {
        await api.post("/shipments", body);
        notify("تم تسجيل الشحنة");
      } else if (selected) {
        await api.patch(`/shipments/${selected.id}`, body);
        notify("تم تعديل الشحنة");
      }
      setDialog(null);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر حفظ الشحنة")); }
  }

  async function cancelShipment(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await api.post(`/shipments/${selected.id}/cancel`, { reason });
      notify("تم إلغاء الشحنة");
      setDialog(null);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر إلغاء الشحنة")); }
  }

  async function simpleAction(id: string, action: string, message: string) {
    try {
      await api.post(`/shipments/${id}/${action}`, {});
      notify(message);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر تنفيذ العملية")); }
  }

  async function openDetail(row: ApiRow) {
    try { setDetail(await api.get<ApiRow>(`/shipments/${row.id}`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل تفاصيل الشحنة")); }
  }

  return (
    <>
      <PortalPanel title="شحناتي" note="تُعرض شحناتك فقط؛ توثيق المركبة يخضع لفحص خارجي."
        action={portalCan(role, "create-shipment") && <button className="primary" onClick={() => openForm()}>＋ شحنة جديدة</button>}>
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الشحنات...</div> : (
          <PortalTableRows rows={rows} columns={["id", "status", "material", "expectedWeightKg", "deliveryZone", "listedAt"]}
            actions={(row) => (
              <>
                <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>
                {portalCan(role, "edit-shipment") && <button className="link" onClick={() => openForm(row)}>تعديل</button>}
                {portalCan(role, "verify-shipment") && <button className="link" onClick={() => void simpleAction(String(row.id), "verify", "تم إرسال الشحنة للتوثيق")}>توثيق</button>}
                {portalCan(role, "relist-shipment") && <button className="link" onClick={() => void simpleAction(String(row.id), "relist-request", "تم طلب إعادة الإدراج")}>إعادة إدراج</button>}
                {portalCan(role, "withdraw-shipment") && <button className="link" onClick={() => void simpleAction(String(row.id), "withdraw", "تم سحب الشحنة")}>سحب</button>}
                {portalCan(role, "cancel-shipment") && <button className="link danger-link" onClick={() => { setSelected(row); setReason(""); setDialog("cancel"); }}>إلغاء</button>}
              </>
            )} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل الشحنة" record={detail} onClose={() => setDetail(null)} />
      {dialog === "cancel" && selected && (
        <ActionDialog title="إلغاء الشحنة" onClose={() => setDialog(null)} onSubmit={cancelShipment} submitLabel="تأكيد الإلغاء">
          <label>السبب مكتوب<textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
        </ActionDialog>
      )}
      {(dialog === "create" || dialog === "edit") && (
        <ActionDialog title={dialog === "create" ? "تسجيل شحنة جديدة" : "تعديل الشحنة"} onClose={() => setDialog(null)} onSubmit={submitForm}>
          <label>المادة<select value={form.materialId} onChange={(event) => setForm({ ...form, materialId: event.target.value, gradeId: "" })} required>
            <option value="">اختر المادة</option>{materials.map((item) => <option key={String(item.id)} value={String(item.id)}>{String(item.name)}</option>)}
          </select></label>
          <label>الدرجة<select value={form.gradeId} onChange={(event) => setForm({ ...form, gradeId: event.target.value })} required>
            <option value="">اختر الدرجة</option>{(grades ?? []).map((grade) => <option key={String(grade.id)} value={String(grade.id)}>{String(grade.name)}</option>)}
          </select></label>
          <label>الوزن المتوقع بالكيلوغرام<input value={form.expectedWeightKg} onChange={(event) => setForm({ ...form, expectedWeightKg: event.target.value })} inputMode="numeric" required /></label>
          <label>رقم اللوحة<input value={form.plateNumber} onChange={(event) => setForm({ ...form, plateNumber: event.target.value })} required /></label>
          <label>اسم السائق<input value={form.driverName} onChange={(event) => setForm({ ...form, driverName: event.target.value })} /></label>
          <label>هاتف السائق<input value={form.driverPhone} onChange={(event) => setForm({ ...form, driverPhone: event.target.value })} /></label>
          <label>منطقة التسليم<input value={form.deliveryZone} onChange={(event) => setForm({ ...form, deliveryZone: event.target.value })} /></label>
          <label>عنوان التسليم<input value={form.deliveryAddress} onChange={(event) => setForm({ ...form, deliveryAddress: event.target.value })} /></label>
          {dialog === "create" && <label>صورة المركبة (اختياري)<input type="file" accept="image/*" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} /></label>}
        </ActionDialog>
      )}
    </>
  );
}

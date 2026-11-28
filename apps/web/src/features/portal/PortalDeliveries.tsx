"use client";

import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { formatMoneyCents, formatWeightKg } from "../../shared/lib/format";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, DetailDialog, errorMessage, fieldValue, PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";

export default function PortalDeliveries({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/delivery");
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const [selected, setSelected] = useState<ApiRow | null>(null);
  const [weight, setWeight] = useState("");
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState<ApiRow | null>(null);

  async function openDetail(row: ApiRow) {
    try { setDetail(await api.get<ApiRow>(`/delivery/${row.dealId}`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل تفاصيل التسليم")); }
  }

  async function showPreview() {
    if (!selected || !weight) return;
    try {
      setPreview(await api.get<ApiRow>(`/delivery/${selected.dealId}/preview?receivedWeightKg=${Number(weight)}`));
    } catch (caught) { setError(errorMessage(caught, "تعذر حساب معاينة الاستلام")); }
  }

  async function receive(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await api.post(`/delivery/${selected.dealId}/receive`, { receivedWeightKg: Number(weight), ...(notes ? { notes } : {}) });
      notify("تم تسجيل وزن الاستلام");
      setSelected(null);
      setPreview(null);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر تسجيل الاستلام")); }
  }

  async function confirm(row: ApiRow) {
    try {
      const result = await api.post<{ amountCents: number }>(`/delivery/${row.dealId}/confirm`, {});
      notify(`تم تأكيد الاستلام وترحيل ${formatMoneyCents(result.amountCents)}`);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر تأكيد الاستلام")); }
  }

  return (
    <>
      <PortalPanel title="التسليم والاستلام" note="التأكيد التلقائي يتم بعد انقضاء المهلةإذا لم يفتح نزاع.">
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل التسليمات...</div> : (
          <PortalTableRows rows={rows} columns={["dealId", "loadedWeightKg", "receivedWeightKg", "differenceKg", "withinTolerance", "status", "autoConfirmAt"]}
            actions={(row) => (
              <>
                <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>
                {portalCan(role, "receive-delivery") && <button className="link" onClick={() => { setSelected(row); setWeight(""); setNotes(""); setPreview(null); }}>تسجيل الاستلام</button>}
                {portalCan(role, "confirm-delivery") && <button className="link" onClick={() => void confirm(row)}>تأكيد الاستلام</button>}
              </>
            )} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل التسليم" record={detail} onClose={() => setDetail(null)} />
      {selected && (
        <ActionDialog title={`استلام الصفقة ${selected.dealId}`} onClose={() => setSelected(null)} onSubmit={receive} submitLabel="تسجيل الوزن">
          <label>الوزن المستلم بالكيلوغرام<input value={weight} onChange={(event) => setWeight(event.target.value)} inputMode="numeric" required /></label>
          <label>ملاحظات<textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          <button type="button" className="link" onClick={() => void showPreview()}>معاينة أثر الوزن قبل الحفظ</button>
          {preview && <div className="auth-warning">
            الفرق: {fieldValue("differenceKg", preview.differenceKg)} · ضمن السماحية: {preview.withinTolerance === true ? "نعم" : "لا"} ·
            يفتح نزاعاً: {preview.wouldOpenDispute === true ? "نعم" : "لا"} · حجز تقديري: {formatMoneyCents(preview.estimatedHoldCents)} ·
            وزن المحاسبة: {formatWeightKg(preview.accountingWeightKg)}
          </div>}
        </ActionDialog>
      )}
    </>
  );
}

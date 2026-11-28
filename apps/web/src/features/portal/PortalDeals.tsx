"use client";

import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, DetailDialog, errorMessage, PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";

export default function PortalDeals({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/deals");
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const [statement, setStatement] = useState<ApiRow | null>(null);
  const [selected, setSelected] = useState<ApiRow | null>(null);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<ApiRow | null>(null);

  async function openDetail(row: ApiRow) {
    try { setDetail(await api.get<ApiRow>(`/deals/${row.id}`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل تفاصيل الصفقة")); }
  }

  async function openStatement(row: ApiRow) {
    try { setStatement(await api.get<ApiRow>(`/deals/${row.id}/statement`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل كشف الصفقة")); }
  }

  async function previewCancel(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      const result = await api.post<ApiRow>(`/deals/${selected.id}/cancel`, { reason, confirm: false });
      setPreview(result);
    } catch (caught) { setError(errorMessage(caught, "تعذر حساب غرامة الإلغاء")); }
  }

  async function confirmCancel() {
    if (!selected || !preview?.allowed) return;
    try {
      await api.post(`/deals/${selected.id}/cancel`, { reason, confirm: true });
      notify("تم إلغاء الصفقة");
      setSelected(null);
      setPreview(null);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر إلغاء الصفقة")); }
  }

  return (
    <>
      <PortalPanel title="صفقاتي" note="الصفقات المعتمدة لا تُلغى من الطرف دون موافقة الإدارة.">
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الصفقات...</div> : (
          <PortalTableRows rows={rows} columns={["id", "shipmentId", "status", "paymentTerms", "lockedPriceCents", "lockedWeightKg", "createdAt"]}
            actions={(row) => (
              <>
                <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>
                <button className="link" onClick={() => void openStatement(row)}>كشف الصفقة</button>
                {portalCan(role, "cancel-deal") && <button className="link danger-link" onClick={() => { setSelected(row); setReason(""); setPreview(null); }}>إلغاء</button>}
              </>
            )} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل الصفقة" record={detail} onClose={() => setDetail(null)} />
      <DetailDialog title="كشف الصفقة" record={statement} onClose={() => setStatement(null)} />
      {selected && (
        <ActionDialog title="إلغاء الصفقة" onClose={() => { setSelected(null); setPreview(null); }} onSubmit={previewCancel} submitLabel="عرض تبعات الإلغاء">
          <label>السبب مكتوب<textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
        </ActionDialog>
      )}
      {preview && (
        <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreview(null); }}>
          <div className="dialog" role="dialog" aria-modal="true">
            <div className="dialog-title"><h2>تبعات الإلغاء</h2><button type="button" className="link" onClick={() => setPreview(null)}>إغلاق</button></div>
            <div className="note">الغرامة المتوقعة: {String(preview.penaltyCents ?? 0)} cent · تتطلب موافقة الإدارة: {preview.requiresAdminApproval === true ? "نعم" : "لا"}</div>
            {preview.error && <div className="auth-error">{String(preview.error)}</div>}
            {preview.allowed === true && <button className="primary" onClick={() => void confirmCancel()}>تأكيد الإلغاء نهائياً</button>}
          </div>
        </div>
      )}
    </>
  );
}

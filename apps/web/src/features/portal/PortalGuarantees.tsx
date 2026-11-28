"use client";

import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, DetailDialog, errorMessage, PortalPanel, PortalTableRows, uploadEvidence, usePortalList, type ApiRow } from "./portal-ui";

export default function PortalGuarantees({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/guarantees");
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const [dialog, setDialog] = useState<"sign" | "collect" | null>(null);
  const [selected, setSelected] = useState<ApiRow | null>(null);
  const [password, setPassword] = useState("");
  const [farmerId, setFarmerId] = useState("");
  const [amountCents, setAmountCents] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function openDetail(row: ApiRow) {
    try { setDetail(await api.get<ApiRow>(`/guarantees/${row.id}`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل تفاصيل الكفالة")); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      if (dialog === "sign") {
        await api.post(`/guarantees/${selected.id}/sign`, { password });
        notify("تم توقيع عقد الكفالة وأصبح نافذاً");
      } else {
        const proofId = (await uploadEvidence(proof as File)).id;
        await api.post(`/guarantees/${selected.id}/collect`, { farmerId, amountCents: Number(amountCents), proofId });
        notify("تم تحصيل الدين من الكفالة");
      }
      setDialog(null);
      setPassword("");
      setAmountCents("");
      await reload();
    } catch (caught) {
      setError(errorMessage(caught, "تعذر تنفيذ عملية الكفالة"));
    } finally { setSaving(false); }
  }

  return (
    <>
      <PortalPanel title="كفالاتي" note="التوقيع يتطلب إدخال كلمة المرور مجدداً؛ والتحصيل يتطلب إثباتاً مرفقاً.">
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الكفالات...</div> : (
          <PortalTableRows rows={rows} columns={["id", "capCents", "usedCents", "remainingCents", "status", "signedAt"]}
            actions={(row) => (
              <>
                <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>
                {portalCan(role, "sign-guarantee") && row.status === "DRAFT" && <button className="link" onClick={() => { setSelected(row); setPassword(""); setDialog("sign"); }}>توقيع العقد</button>}
                {portalCan(role, "collect-guarantee") && row.status === "ACTIVE" && <button className="link" onClick={() => { setSelected(row); setFarmerId(""); setAmountCents(""); setProof(null); setDialog("collect"); }}>تحصيل دين</button>}
              </>
            )} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل الكفالة" record={detail} onClose={() => setDetail(null)} />
      {dialog && (
        <ActionDialog title={dialog === "sign" ? "توقيع عقد الكفالة" : "تحصيل دين من الكفالة"} onClose={() => setDialog(null)} onSubmit={submit} submitLabel={saving ? "جارٍ التنفيذ..." : "تأكيد"}>
          {dialog === "sign" ? (
            <label>كلمة المرور لإعادة التحقق<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          ) : <>
            <div className="note">السقف المتبقي: {formatMoneyCents(selected?.remainingCents)}</div>
            <label>معرّف الفلاح<input value={farmerId} onChange={(event) => setFarmerId(event.target.value)} required /></label>
            <label>المبلغ بالـ cent<input value={amountCents} onChange={(event) => setAmountCents(event.target.value)} inputMode="numeric" required /></label>
            <label>إثبات الدين<input type="file" onChange={(event) => setProof(event.target.files?.[0] ?? null)} required /></label>
          </>}
        </ActionDialog>
      )}
    </>
  );
}

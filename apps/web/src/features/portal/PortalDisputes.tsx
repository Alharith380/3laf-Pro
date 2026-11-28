"use client";

import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, DetailDialog, errorMessage, PortalPanel, PortalTableRows, uploadEvidence, usePortalList, type ApiRow } from "./portal-ui";

export default function PortalDisputes({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/disputes");
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const [dialog, setDialog] = useState<"open" | "evidence" | null>(null);
  const [selected, setSelected] = useState<ApiRow | null>(null);
  const [dealId, setDealId] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  async function openDetail(row: ApiRow) {
    try { setDetail(await api.get<ApiRow>(`/disputes/${row.id}`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل تفاصيل النزاع")); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const evidenceIds: string[] = [];
      for (const file of files) evidenceIds.push((await uploadEvidence(file)).id);
      if (dialog === "open") {
        await api.post("/disputes", { dealId, description, evidenceIds });
        notify("تم فتح النزاع وإدخال الأدلة");
      } else if (selected) {
        await api.post(`/disputes/${selected.id}/evidence`, { evidenceIds });
        notify("تمت إضافة الأدلة إلى النزاع");
      }
      setDialog(null);
      setFiles([]);
      setDescription("");
      await reload();
    } catch (caught) {
      setError(errorMessage(caught, "تعذر حفظ النزاع أو الأدلة"));
    } finally { setSaving(false); }
  }

  return (
    <>
      <PortalPanel title="النزاعات" note="تُحجز المبالغ محل النزاع ولا تُرحَّل قبل صدور قرار الإدارة."
        action={portalCan(role, "open-dispute") && <button className="primary" onClick={() => { setDealId(""); setDescription(""); setFiles([]); setDialog("open"); }}>＋ فتح نزاع</button>}>
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل النزاعات...</div> : (
          <PortalTableRows rows={rows} columns={["id", "dealId", "status", "decision", "heldCents", "windowClosesAt", "createdAt"]}
            actions={(row) => (
              <>
                <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>
                {portalCan(role, "add-evidence") && <button className="link" onClick={() => { setSelected(row); setFiles([]); setDialog("evidence"); }}>إضافة دليل</button>}
              </>
            )} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل النزاع" record={detail} onClose={() => setDetail(null)} />
      {dialog && (
        <ActionDialog title={dialog === "open" ? "فتح نزاع جديد" : "إضافة أدلة"} onClose={() => setDialog(null)} onSubmit={submit} submitLabel={saving ? "جارٍ الرفع..." : "حفظ"}>
          {dialog === "open" && <>
            <label>معرّف الصفقة<input value={dealId} onChange={(event) => setDealId(event.target.value)} required /></label>
            <label>وصف النزاع<textarea value={description} onChange={(event) => setDescription(event.target.value)} required /></label>
          </>}
          <label>الأدلة (صور أو مستندات — إلزامي)<input type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []))} required /></label>
          <div className="note">{files.length} ملفاً محدداً للرفع</div>
        </ActionDialog>
      )}
    </>
  );
}

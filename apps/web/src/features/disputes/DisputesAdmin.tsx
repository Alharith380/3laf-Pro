"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Dispute = Record<string, unknown> & { id: string; status?: string; windowClosesAt?: string };

export default function DisputesAdmin() {
  const [rows, setRows] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Dispute | null>(null);
  const [dialog, setDialog] = useState<"decision" | "reopen" | null>(null);
  const [decision, setDecision] = useState("ACCEPT");
  const [deductCents, setDeductCents] = useState("0");
  const [reason, setReason] = useState("");
  const [ownerApproved, setOwnerApproved] = useState(false);
  const role = getCachedRole();

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Dispute[]>("/disputes"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل النزاعات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      if (dialog === "decision") {
        await api.post(`/disputes/${selected.id}/review`, {
          decision,
          deductCents: decision === "DEDUCT" ? Number(deductCents) : 0,
          note: reason,
        });
      } else {
        await api.post(`/disputes/${selected.id}/reopen-window`, {
          reason,
          ownerApproved: role === "OWNER" ? true : ownerApproved,
        });
      }
      setDialog(null);
      setReason("");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تنفيذ قرار النزاع");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error} empty={!loading && rows.length === 0}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>النزاعات ومهلة القرار</h2><button className="primary" onClick={load}>تحديث</button></div>
          <DataTable headers={["رقم النزاع", "الحالة", "المبلغ المحجوز", "مهلة الإغلاق", "الإجراء"]}>
            {rows.map((dispute) => (
              <tr key={dispute.id}>
                <td><b>{dispute.id}</b></td>
                <td><StateBadge value={dispute.status} /></td>
                <td>{typeof dispute.heldAmountCents === "number" ? formatMoneyCents(dispute.heldAmountCents) : "—"}</td>
                <td>{String(dispute.windowClosesAt ?? "—")}</td>
                <td className="user-actions">
                  {can(role, "reopen-dispute") && <button className="link" onClick={() => { setSelected(dispute); setReason(""); setOwnerApproved(false); setDialog("reopen"); }}>إعادة فتح المهلة</button>}
                  {can(role, "reopen-dispute") && <button className="link" onClick={() => { setSelected(dispute); setReason(""); setDecision("ACCEPT"); setDialog("decision"); }}>اتخاذ قرار</button>}
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      </AsyncBoundary>
      {dialog && selected && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="dialog" onSubmit={submit}>
            <div className="dialog-title"><h2>{dialog === "decision" ? "قرار النزاع" : "إعادة فتح مهلة النزاع"}</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
            {dialog === "decision" ? (
              <>
                <label>القرار<select value={decision} onChange={(event) => setDecision(event.target.value)}><option value="ACCEPT">ACCEPT</option><option value="DEDUCT">DEDUCT</option><option value="RETURN">RETURN</option><option value="REJECT">REJECT</option></select></label>
                {decision === "DEDUCT" && <label>قيمة الخصم بالـ cent<input value={deductCents} onChange={(event) => setDeductCents(event.target.value)} inputMode="numeric" required /></label>}
              </>
            ) : (
              role === "OFFICE_MANAGER" && <label className="checkbox-label"><input type="checkbox" checked={ownerApproved} onChange={(event) => setOwnerApproved(event.target.checked)} /> موافقة المالك مسجلة</label>
            )}
            <label>السبب / الملاحظة<textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
            <button className="primary" type="submit">تأكيد العملية</button>
          </form>
        </div>
      )}
    </>
  );
}

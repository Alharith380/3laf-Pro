"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Deal = Record<string, unknown> & { id: string; status?: string; lockedPriceCents?: number };

export default function DealsAdmin() {
  const [rows, setRows] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Deal | null>(null);
  const [dialog, setDialog] = useState<"cancel" | "approve" | "details" | null>(null);
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const role = getCachedRole();

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Deal[]>("/deals"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل الصفقات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function approve() {
    if (!selected) return;
    try {
      await api.post(`/deals/${selected.id}/approve`, {});
      setDialog(null);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر اعتماد الصفقة");
    }
  }

  async function previewCancel() {
    if (!selected) return;
    try {
      setPreview(await api.post<Record<string, unknown>>(`/deals/${selected.id}/cancel`, { reason, confirm: false }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر معاينة الإلغاء");
    }
  }

  async function confirmCancel() {
    if (!selected) return;
    try {
      await api.post(`/deals/${selected.id}/cancel`, { reason, confirm: true });
      setDialog(null);
      setPreview(null);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تنفيذ الإلغاء");
    }
  }

  async function openDetails(deal: Deal) {
    try {
      const detail = await api.get<Deal>(`/deals/${deal.id}`);
      setSelected(detail);
      setDialog("details");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل تفاصيل الصفقة");
    }
  }

  function submitPreview(event: FormEvent) {
    event.preventDefault();
    void previewCancel();
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error} empty={!loading && rows.length === 0}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>الصفقات المثبتة السعر</h2><button className="primary" onClick={load}>تحديث</button></div>
          <DataTable headers={["رقم الصفقة", "الحالة", "السعر المثبت", "الوزن", "الإجراء"]}>
            {rows.map((deal) => (
              <tr key={deal.id}>
                <td><b>{String(deal.id)}</b></td>
                <td><StateBadge value={deal.status} /></td>
                <td>{typeof deal.lockedPriceCents === "number" ? formatMoneyCents(deal.lockedPriceCents) : "—"}</td>
                <td>{String(deal.lockedWeightKg ?? deal.weightKg ?? "—")}</td>
                <td className="user-actions">
                  <button className="link" onClick={() => openDetails(deal)}>التفاصيل</button>
                  {can(role, "approve-deal") && deal.status === "PENDING_APPROVAL" && <button className="link" onClick={() => { setSelected(deal); setDialog("approve"); }}>اعتماد</button>}
                  {can(role, "cancel-deal") && <button className="link danger-link" onClick={() => { setSelected(deal); setReason(""); setPreview(null); setDialog("cancel"); }}>إلغاء</button>}
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      </AsyncBoundary>

      {dialog && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          {dialog === "approve" ? (
            <div className="dialog"><div className="dialog-title"><h2>اعتماد الصفقة</h2><button className="link" onClick={() => setDialog(null)}>إغلاق</button></div><p>اعتماد هذه الصفقة لا يعيد حساب السعر المثبت.</p><button className="primary" onClick={approve}>اعتماد الصفقة</button></div>
          ) : dialog === "details" && selected ? (
            <div className="dialog"><div className="dialog-title"><h2>تفاصيل الصفقة</h2><button className="link" onClick={() => setDialog(null)}>إغلاق</button></div><div className="shipment-details"><p><b>الحالة:</b> {String(selected.status ?? "—")}</p><p><b>السعر المثبت:</b> {typeof selected.lockedPriceCents === "number" ? formatMoneyCents(selected.lockedPriceCents) : "—"}</p></div></div>
          ) : (
            <form className="dialog" onSubmit={submitPreview}>
              <div className="dialog-title"><h2>إلغاء الصفقة</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
              <label>سبب الإلغاء<textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
              <button className="secondary" type="submit">معاينة الإلغاء</button>
              {preview && <div className="auth-warning"><b>المعاينة:</b> allowed={String(preview.allowed)}, penaltyCents={String(preview.penaltyCents ?? 0)}, requiresAdminApproval={String(preview.requiresAdminApproval)}</div>}
              {preview?.allowed === true && <button className="primary" type="button" onClick={confirmCancel}>تنفيذ الإلغاء</button>}
            </form>
          )}
        </div>
      )}
    </>
  );
}

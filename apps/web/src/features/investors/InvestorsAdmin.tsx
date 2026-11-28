"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Investor = Record<string, unknown> & {
  id: string;
  fullName?: string;
  phone?: string;
  nationalId?: string;
  iban?: string;
  address?: string;
  capitalAmountCents?: number;
  requestedAmountCents?: number;
  capitalStatus?: string;
  accountStatus?: string;
  postedAt?: string | null;
};

/** OFFICE_MANAGER confirms receipt; FINANCE_MANAGER posts the capital into the ledger. */
export function InvestorsAdmin({
  notify,
  viewerRole,
}: {
  notify: (message: string) => void;
  viewerRole?: string;
}) {
  const [rows, setRows] = useState<Investor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Investor | null>(null);
  const [note, setNote] = useState("");
  const canApprove = viewerRole === "OFFICE_MANAGER";
  const canPost = viewerRole === "FINANCE_MANAGER";

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Investor[]>("/investors"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل طلبات المستثمرين");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function act(investor: Investor, action: "approve" | "reject" | "post-capital") {
    try {
      const body = action === "approve" ? { note: note.trim() || undefined }
        : action === "reject" ? { reason: note.trim() }
          : {};
      await api.post(`/investors/${investor.id}/${action}`, body);
      notify(action === "approve" ? "تم اعتماد المستثمر وتأكيد استلام المبلغ"
        : action === "reject" ? "رُفض طلب المستثمر"
          : "أُضيف رأس المال إلى الدفتر");
      setDetail(null);
      setNote("");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تنفيذ العملية");
    }
  }

  async function openDetail(id: string) {
    setNote("");
    try {
      setDetail(await api.get<Investor>(`/investors/${id}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل بيانات المستثمر");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title">
            <h2>طلبات المستثمرين ورأس المال</h2>
            <small>الحد الأدنى للاستثمار 50$. مدير المكتب يؤكد الاستلام، والمالية تُقيّد المبلغ في الدفتر.</small>
            <button className="primary" onClick={() => void load()}>تحديث</button>
          </div>
          {rows.length ? (
            <DataTable headers={["المستثمر", "الهاتف", "المبلغ", "حالة الحساب", "حالة رأس المال", "الإجراء"]}>
              {rows.map((investor) => (
                <tr key={investor.id}>
                  <td><b>{investor.fullName ?? investor.id}</b></td>
                  <td dir="ltr">{investor.phone ?? "—"}</td>
                  <td>{typeof investor.capitalAmountCents === "number" ? formatMoneyCents(investor.capitalAmountCents) : "—"}</td>
                  <td><StateBadge value={investor.accountStatus} /></td>
                  <td><StateBadge value={investor.capitalStatus} /></td>
                  <td className="user-actions">
                    <button className="link" onClick={() => void openDetail(investor.id)}>البيانات</button>
                    {canApprove && investor.capitalStatus === "PENDING_RECEIPT" && (
                      <button className="link" onClick={() => void act(investor, "approve")}>اعتماد وتأكيد الاستلام</button>
                    )}
                    {canPost && investor.capitalStatus === "RECEIVED" && (
                      <button className="link" onClick={() => void act(investor, "post-capital")}>إضافة للدفتر</button>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : <div className="empty">لا توجد طلبات استثمار بعد</div>}
        </section>
      </AsyncBoundary>
      {detail && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}>
          <div className="dialog wide" role="dialog" aria-modal="true">
            <div className="dialog-title"><h2>بيانات {detail.fullName ?? detail.id}</h2><button type="button" className="link" onClick={() => setDetail(null)}>إغلاق</button></div>
            <div className="table-wrap"><table><tbody>
              <tr><td><b>رقم الهوية</b></td><td dir="ltr">{detail.nationalId ?? "—"}</td></tr>
              <tr><td><b>الآيبان</b></td><td dir="ltr">{detail.iban ?? "—"}</td></tr>
              <tr><td><b>العنوان</b></td><td>{detail.address ?? "—"}</td></tr>
              <tr><td><b>المبلغ المطلوب</b></td><td>{typeof detail.requestedAmountCents === "number" ? formatMoneyCents(detail.requestedAmountCents) : "—"}</td></tr>
              <tr><td><b>حالة رأس المال</b></td><td><StateBadge value={detail.capitalStatus} /></td></tr>
              <tr><td><b>تاريخ القيد</b></td><td>{detail.postedAt ?? "—"}</td></tr>
            </tbody></table></div>
            {(canApprove || canPost) && (
              <>
                <label>ملاحظة / سبب الرفض
                  <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="اختياري عند الاعتماد، مطلوب عند الرفض" />
                </label>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {canApprove && detail.capitalStatus === "PENDING_RECEIPT" && (
                    <>
                      <button className="primary" type="button" onClick={() => void act(detail, "approve")}>اعتماد وتأكيد الاستلام</button>
                      <button type="button" onClick={() => void act(detail, "reject")}>رفض الطلب</button>
                    </>
                  )}
                  {canPost && detail.capitalStatus === "RECEIVED" && (
                    <button className="primary" type="button" onClick={() => void act(detail, "post-capital")}>إضافة رأس المال للدفتر</button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

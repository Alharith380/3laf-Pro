"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Payment = Record<string, unknown> & { id: string; recordStatus?: string; amountCents?: number };

export default function PaymentsAdmin() {
  const [rows, setRows] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Payment | null>(null);
  const [dialog, setDialog] = useState<"create" | "result" | null>(null);
  const [partyId, setPartyId] = useState("");
  const [amountCents, setAmountCents] = useState("");
  const [method, setMethod] = useState("TRANSFER");
  const [reference, setReference] = useState("");
  const [resultStatus, setResultStatus] = useState("CONFIRMED");
  const [resultRef, setResultRef] = useState("");
  const [failureCode, setFailureCode] = useState("");
  const [suspense, setSuspense] = useState<Payment[]>([]);
  const [detail, setDetail] = useState<Payment | null>(null);
  const role = getCachedRole();

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Payment[]>("/payments"));
      if (can(role, "view-suspense")) {
        setSuspense(await api.get<Payment[]>("/payments/suspense"));
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل الدفعات");
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(payment: Payment) {
    try {
      setDetail(await api.get<Payment>(`/payments/${payment.id}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل تفاصيل الدفعة");
    }
  }

  useEffect(() => { void load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (dialog === "create") {
        await api.post("/payments", {
          partyId,
          amountCents: Number(amountCents),
          paidAt: new Date().toISOString(),
          method,
          reference,
        });
      } else if (selected) {
        await api.post(`/payments/${selected.id}/result`, resultStatus === "CONFIRMED"
          ? { status: "CONFIRMED", resultRef }
          : { status: "FAILED", failureCode });
      }
      setDialog(null);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تنفيذ الدفعة");
    }
  }

  async function confirm(payment: Payment) {
    try {
      await api.post(`/payments/${payment.id}/confirm`, {});
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تأكيد الدفعة");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>الدفعات ونتائج الدفع</h2>{can(role, "create-payment") && <button className="primary" onClick={() => setDialog("create")}>تسجيل دفعة</button>}</div>
          <DataTable headers={["رقم الدفعة", "الطرف", "المبلغ", "الحالة", "المرجع", "الإجراء"]}>
            {rows.map((payment) => (
              <tr key={payment.id}>
                <td><b>{payment.id}</b></td>
                <td>{String(payment.partyId ?? "—")}</td>
                <td>{typeof payment.amountCents === "number" ? formatMoneyCents(payment.amountCents) : "—"}</td>
                <td><StateBadge value={payment.recordStatus} /></td>
                <td>{String(payment.reference ?? "—")}</td>
                <td className="user-actions">
                  <button className="link" onClick={() => void openDetail(payment)}>تفاصيل</button>
                  {can(role, "confirm-payment") && payment.recordStatus === "PENDING" && <button className="link" onClick={() => confirm(payment)}>تأكيد يدوي</button>}
                  {can(role, "payment-result") && payment.recordStatus === "PENDING" && <button className="link" onClick={() => { setSelected(payment); setResultStatus("CONFIRMED"); setResultRef(""); setFailureCode(""); setDialog("result"); }}>نتيجة إلكترونية</button>}
                </td>
              </tr>
            ))}
          </DataTable>
          {!rows.length && <div className="empty">لا توجد دفعات مسجلة</div>}
        </section>
        {can(role, "view-suspense") && (
          <section className="panel table-panel">
            <div className="panel-title"><h2>الحساب المعلّق</h2><small>دفعات بانتظار المطابقة قبل ترحيلها.</small></div>
            {suspense.length ? (
              <DataTable headers={["رقم الدفعة", "الطرف", "المبلغ", "المرجع", "التوقيت"]}>
                {suspense.map((item) => (
                  <tr key={item.id}>
                    <td><b>{item.id}</b></td>
                    <td>{String(item.partyId ?? "—")}</td>
                    <td>{typeof item.amountCents === "number" ? formatMoneyCents(item.amountCents) : "—"}</td>
                    <td>{String(item.reference ?? "—")}</td>
                    <td>{String(item.paidAt ?? item.createdAt ?? "—")}</td>
                  </tr>
                ))}
              </DataTable>
            ) : <div className="empty">لا توجد دفعات معلّقة</div>}
          </section>
        )}
      </AsyncBoundary>
      {detail && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}>
          <div className="dialog">
            <div className="dialog-title"><h2>تفاصيل الدفعة</h2><button type="button" className="link" onClick={() => setDetail(null)}>إغلاق</button></div>
            <div className="table-wrap"><table><tbody>
              {Object.entries(detail).filter(([, value]) => value === null || ["string", "number", "boolean"].includes(typeof value)).map(([key, value]) => (
                <tr key={key}><td><b>{key}</b></td><td dir="ltr">{String(value ?? "—")}</td></tr>
              ))}
            </tbody></table></div>
          </div>
        </div>
      )}
      {dialog && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="dialog" onSubmit={submit}>
            <div className="dialog-title"><h2>{dialog === "create" ? "تسجيل دفعة" : "تسجيل نتيجة الدفع"}</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
            {dialog === "create" ? (
              <>
                <label>معرّف الطرف<input value={partyId} onChange={(event) => setPartyId(event.target.value)} required /></label>
                <label>المبلغ بالـ cent<input value={amountCents} onChange={(event) => setAmountCents(event.target.value)} inputMode="numeric" required /></label>
                <label>وسيلة الدفع<select value={method} onChange={(event) => setMethod(event.target.value)}><option value="CASH">CASH</option><option value="TRANSFER">TRANSFER</option><option value="WALLET">WALLET</option></select></label>
                <label>المرجع<input value={reference} onChange={(event) => setReference(event.target.value)} required /></label>
              </>
            ) : (
              <>
                <label>النتيجة<select value={resultStatus} onChange={(event) => setResultStatus(event.target.value)}><option value="CONFIRMED">CONFIRMED</option><option value="FAILED">FAILED</option></select></label>
                {resultStatus === "CONFIRMED" ? <label>مرجع النتيجة<input value={resultRef} onChange={(event) => setResultRef(event.target.value)} required /></label> : <label>رمز الفشل<input value={failureCode} onChange={(event) => setFailureCode(event.target.value)} required /></label>}
              </>
            )}
            <button className="primary" type="submit">حفظ الدفعة</button>
          </form>
        </div>
      )}
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Settlement = Record<string, unknown> & { id: string; status?: string };
type Due = Record<string, unknown> & { partyId: string };

export default function SettlementsAdmin() {
  const [rows, setRows] = useState<Settlement[]>([]);
  const [dues, setDues] = useState<Due[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Settlement | null>(null);
  const [statement, setStatement] = useState<Record<string, unknown> | null>(null);
  const role = getCachedRole();
  const canViewDues = can(role, "view-dues");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const list = await api.get<Settlement[]>("/settlements");
      setRows(list);
      if (canViewDues) {
        setDues(await api.get<Due[]>("/settlements/dues"));
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل التسويات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function execute(id: string) {
    try {
      await api.post(`/settlements/${id}/execute`, {});
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تنفيذ التسوية");
    }
  }

  async function approve(id: string) {
    try {
      await api.post(`/settlements/${id}/approve`, {});
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر اعتماد التسوية");
    }
  }

  async function openDetail(id: string) {
    try {
      setDetail(await api.get<Settlement>(`/settlements/${id}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل تفاصيل التسوية");
    }
  }

  async function openStatement(id: string) {
    try {
      setStatement(await api.get<Record<string, unknown>>(`/settlements/${id}/statements`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل كشف الطرف");
    }
  }

  const statementLines = Array.isArray(statement?.lines) ? statement.lines as Record<string, unknown>[] : [];

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>التسويات والمستحقات</h2><button className="primary" onClick={load}>تحديث</button></div>
          <DataTable headers={["رقم التسوية", "المستحق", "الحالة", "التجميد", "الإجراء"]}>
            {rows.map((settlement) => (
              <tr key={settlement.id}>
                <td><b>{settlement.id}</b></td>
                <td>{typeof settlement.amountCents === "number" ? formatMoneyCents(settlement.amountCents) : "—"}</td>
                <td><StateBadge value={settlement.status} /></td>
                <td>{settlement.status === "DEFERRED" ? `الصرف مؤجل حتى انتهاء التجميد${settlement.deferredUntil ? `: ${String(settlement.deferredUntil)}` : ""}` : "—"}</td>
                <td className="user-actions">
                  <button className="link" onClick={() => void openDetail(settlement.id)}>تفاصيل</button>
                  <button className="link" onClick={() => void openStatement(settlement.id)}>كشف الطرف</button>
                  {can(role, "approve-settlement") && settlement.status === "IN_REVIEW" && <button className="link" onClick={() => approve(settlement.id)}>اعتماد المالك</button>}
                  {can(role, "execute-settlement") && <button className="link" onClick={() => execute(settlement.id)}>تنفيذ</button>}
                </td>
              </tr>
            ))}
          </DataTable>
          {!rows.length && <div className="empty">لا توجد تسويات مسجلة</div>}
        </section>
        {canViewDues && (
          <section className="panel table-panel">
            <div className="panel-title"><h2>المستحقات حسب الطرف</h2><small>لا يُصرف مستحق التاجر قبل دفعة المجرشة إلا بائتمان معتمد ضمن السقف.</small></div>
            {dues.length ? (
              <DataTable headers={["الطرف", "المستحق", "التعرض الكلي", "سقف التعرض", "قابل للصرف"]}>
                {dues.map((due) => (
                  <tr key={due.partyId}>
                    <td><b>{due.partyId}</b></td>
                    <td>{typeof due.dueCents === "number" ? formatMoneyCents(due.dueCents) : "—"}</td>
                    <td>{typeof due.exposureCents === "number" ? formatMoneyCents(due.exposureCents) : "—"}</td>
                    <td>{typeof due.exposureCapCents === "number" ? formatMoneyCents(due.exposureCapCents) : "—"}</td>
                    <td>{due.payable === true ? "نعم" : `لا — ${String(due.blockedReason ?? "تجاوز السقف")}`}</td>
                  </tr>
                ))}
              </DataTable>
            ) : <div className="empty">لا توجد مستحقات مجدولة أو مؤجلة</div>}
          </section>
        )}
      </AsyncBoundary>
      {detail && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}>
          <div className="dialog">
            <div className="dialog-title"><h2>تفاصيل التسوية</h2><button type="button" className="link" onClick={() => setDetail(null)}>إغلاق</button></div>
            <div className="table-wrap"><table><tbody>
              {Object.entries(detail).filter(([, value]) => value === null || ["string", "number", "boolean"].includes(typeof value)).map(([key, value]) => (
                <tr key={key}><td><b>{key}</b></td><td dir="ltr">{String(value ?? "—")}</td></tr>
              ))}
            </tbody></table></div>
          </div>
        </div>
      )}
      {statement && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setStatement(null); }}>
          <div className="dialog">
            <div className="dialog-title"><h2>كشف حساب الطرف</h2><button type="button" className="link" onClick={() => setStatement(null)}>إغلاق</button></div>
            <div className="note">الرصيد الختامي: {typeof statement.closingBalanceCents === "number" ? formatMoneyCents(statement.closingBalanceCents) : "—"}</div>
            {statementLines.length ? (
              <DataTable headers={Object.keys(statementLines[0]).slice(0, 6)}>
                {statementLines.map((line, index) => <tr key={index}>{Object.keys(statementLines[0]).slice(0, 6).map((key) => <td key={key}>{String(line[key] ?? "—")}</td>)}</tr>)}
              </DataTable>
            ) : <div className="empty">لا توجد حركات لهذا الطرف</div>}
          </div>
        </div>
      )}
    </>
  );
}

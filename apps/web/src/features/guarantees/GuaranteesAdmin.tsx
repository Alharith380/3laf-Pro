"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Guarantee = Record<string, unknown> & { id: string; status?: string };

export default function GuaranteesAdmin() {
  const [rows, setRows] = useState<Guarantee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"create" | "call" | null>(null);
  const [selected, setSelected] = useState<Guarantee | null>(null);
  const [detail, setDetail] = useState<Guarantee | null>(null);
  const [collectorId, setCollectorId] = useState("");
  const [capCents, setCapCents] = useState("");
  const [farmerId, setFarmerId] = useState("");
  const [amountCents, setAmountCents] = useState("");
  const role = getCachedRole();

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Guarantee[]>("/guarantees"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل الكفالات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (dialog === "create") {
        await api.post("/guarantees", { collectorId, capCents: Number(capCents) });
      } else if (selected) {
        // الاستدعاء صلاحية المدير المالي؛ التحصيل نفسه ينفذه الحالب من بوابته.
        await api.post(`/guarantees/${selected.id}/call`, { farmerId, amountCents: Number(amountCents) });
      }
      setDialog(null);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تنفيذ عملية الكفالة");
    }
  }

  async function openDetail(row: Guarantee) {
    try {
      setDetail(await api.get<Guarantee>(`/guarantees/${row.id}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل تفاصيل الكفالة");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>الكفالات والتحصيل</h2>{can(role, "create-guarantee") && <button className="primary" onClick={() => setDialog("create")}>إنشاء عقد كفالة</button>}</div>
          <DataTable headers={["العقد", "الحالب", "السقف", "المتبقي", "الحالة", "الإجراء"]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><b>{row.id}</b></td>
                <td>{String(row.collectorLabel ?? row.collectorId ?? "—")}</td>
                <td>{typeof row.capCents === "number" ? formatMoneyCents(row.capCents) : "—"}</td>
                <td>{typeof row.remainingCents === "number" ? formatMoneyCents(row.remainingCents) : "—"}</td>
                <td><StateBadge value={row.status} /></td>
                <td className="user-actions">
                  <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>
                  {can(role, "call-guarantee") && <button className="link" onClick={() => { setSelected(row); setFarmerId(""); setAmountCents(""); setDialog("call"); }}>استدعاء الكفالة</button>}
                </td>
              </tr>
            ))}
          </DataTable>
          {!rows.length && <div className="empty">لا توجد كفالات مسجلة</div>}
        </section>
      </AsyncBoundary>
      {dialog && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <form className="dialog" onSubmit={submit}>
            <div className="dialog-title"><h2>{dialog === "create" ? "إنشاء عقد كفالة" : "استدعاء الكفالة لدين فلاح"}</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
            {dialog === "create" ? (
              <>
                <label>معرّف الحالب<input value={collectorId} onChange={(event) => setCollectorId(event.target.value)} required /></label>
                <label>السقف بالـ cent<input value={capCents} onChange={(event) => setCapCents(event.target.value)} inputMode="numeric" required /></label>
              </>
            ) : (
              <>
                <label>معرّف الفلاح<input value={farmerId} onChange={(event) => setFarmerId(event.target.value)} required /></label>
                <label>المبلغ بالـ cent<input value={amountCents} onChange={(event) => setAmountCents(event.target.value)} inputMode="numeric" required /></label>
              </>
            )}
            <button className="primary" type="submit">حفظ العملية</button>
          </form>
        </div>
      )}
      {detail && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}>
          <div className="dialog">
            <div className="dialog-title"><h2>تفاصيل الكفالة</h2><button type="button" className="link" onClick={() => setDetail(null)}>إغلاق</button></div>
            <div className="table-wrap"><table><tbody>
              {Object.entries(detail).filter(([, value]) => value === null || ["string", "number", "boolean"].includes(typeof value)).map(([key, value]) => (
                <tr key={key}><td><b>{key}</b></td><td dir="ltr">{String(value ?? "—")}</td></tr>
              ))}
            </tbody></table></div>
          </div>
        </div>
      )}
    </>
  );
}

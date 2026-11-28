"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents, formatWeightKg } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable } from "../../shared/ui";

type Farmer = Record<string, unknown> & { id: string; farmerName?: string };
type Account = Record<string, unknown> & { farmerId: string };
type Aggregated = Record<string, unknown> & { key: string; orders?: Record<string, unknown>[] };

export default function FarmersAdmin() {
  const [rows, setRows] = useState<Farmer[]>([]);
  const [aggregated, setAggregated] = useState<Aggregated[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(false);
  const [userId, setUserId] = useState("");
  const [collectorId, setCollectorId] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const role = getCachedRole();
  const canLink = can(role, "link-farmer");
  const canAggregate = can(role, "view-aggregated-orders");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Farmer[]>("/farmers"));
      if (canAggregate) {
        setAggregated(await api.get<Aggregated[]>("/farmers/aggregated-orders"));
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل الفلاحين");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function submitLink(event: FormEvent) {
    event.preventDefault();
    try {
      await api.post("/farmers", { userId, collectorId });
      setDialog(false);
      setUserId("");
      setCollectorId("");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر ربط الفلاح بالحالب");
    }
  }

  async function openAccount(farmer: Farmer) {
    try {
      setAccount(await api.get<Account>(`/farmers/${farmer.id}/account`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل حساب الفلاح");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>الفلاحون وحساباتهم</h2>{canLink && <button className="primary" onClick={() => setDialog(true)}>ربط فلاح بحالب</button>}</div>
          {rows.length ? (
            <DataTable headers={["الفلاح", "الهاتف", "الحالب", "الرصيد", "الإجراء"]}>
              {rows.map((farmer) => (
                <tr key={farmer.id}>
                  <td><b>{String(farmer.farmerName ?? farmer.id)}</b></td>
                  <td dir="ltr">{String(farmer.phone ?? "—")}</td>
                  <td>{String(farmer.collectorId ?? "غير مربوط")}</td>
                  <td>{typeof farmer.balanceCents === "number" ? formatMoneyCents(farmer.balanceCents) : "—"}{farmer.balanceNegative === true ? " (سالب)" : ""}</td>
                  <td><button className="link" onClick={() => void openAccount(farmer)}>الحساب</button></td>
                </tr>
              ))}
            </DataTable>
          ) : <div className="empty">لا يوجد فلاحون مربوطون بعد</div>}
        </section>
        {canAggregate && (
          <section className="panel table-panel">
            <div className="panel-title"><h2>تجميع طلبات الأعلاف</h2><small>تُجمَّع الطلبات حسب المادة والدرجة حتى اكتمال حمولة شاحنة (25 طناً).</small></div>
            {aggregated.length ? (
              <DataTable headers={["المادة والدرجة", "عدد الطلبات", "الوزن الكلي", "حمولة الشاحنة", "الحالة"]}>
                {aggregated.map((group) => (
                  <tr key={group.key}>
                    <td><b>{group.key}</b></td>
                    <td>{String(group.orders?.length ?? 0)}</td>
                    <td>{typeof group.totalKg === "number" ? formatWeightKg(group.totalKg) : "—"}</td>
                    <td>{typeof group.truckCapacityKg === "number" ? formatWeightKg(group.truckCapacityKg) : "—"}</td>
                    <td>{group.truckFull === true ? "الشاحنة مكتملة" : `متبقٍ ${typeof group.shortfallKg === "number" ? formatWeightKg(group.shortfallKg) : "—"}`}</td>
                  </tr>
                ))}
              </DataTable>
            ) : <div className="empty">لا توجد طلبات أعلاف قيد التجميع</div>}
          </section>
        )}
      </AsyncBoundary>
      {dialog && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(false); }}>
          <form className="dialog" onSubmit={submitLink}>
            <div className="dialog-title"><h2>ربط فلاح بحالب</h2><button type="button" className="link" onClick={() => setDialog(false)}>إغلاق</button></div>
            <label>معرّف حساب الفلاح<input value={userId} onChange={(event) => setUserId(event.target.value)} required /></label>
            <label>معرّف حساب الحالب<input value={collectorId} onChange={(event) => setCollectorId(event.target.value)} required /></label>
            <button className="primary" type="submit">ربط الحساب</button>
          </form>
        </div>
      )}
      {account && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAccount(null); }}>
          <div className="dialog">
            <div className="dialog-title"><h2>حساب {String(account.farmerName ?? account.farmerId)}</h2><button type="button" className="link" onClick={() => setAccount(null)}>إغلاق</button></div>
            <div className="table-wrap"><table><tbody>
              <tr><td><b>الحالب الكفيل</b></td><td>{String(account.collectorLabel ?? "غير مربوط")}</td></tr>
              <tr><td><b>الدين</b></td><td>{typeof account.debtCents === "number" ? formatMoneyCents(account.debtCents) : "—"}</td></tr>
              <tr><td><b>سقف الكفالة</b></td><td>{typeof account.guaranteeCapCents === "number" ? formatMoneyCents(account.guaranteeCapCents) : "—"}</td></tr>
              <tr><td><b>المتبقي من الكفالة</b></td><td>{typeof account.guaranteeRemainingCents === "number" ? formatMoneyCents(account.guaranteeRemainingCents) : "—"}</td></tr>
              <tr><td><b>الرصيد</b></td><td>{typeof account.balanceCents === "number" ? formatMoneyCents(account.balanceCents) : "—"}{account.balanceNegative === true ? " (سالب — يظهر كما هو ولا يُصفَّر)" : ""}</td></tr>
              <tr><td><b>عدد الأمانات</b></td><td>{String(account.consignmentCount ?? 0)}</td></tr>
            </tbody></table></div>
          </div>
        </div>
      )}
    </>
  );
}

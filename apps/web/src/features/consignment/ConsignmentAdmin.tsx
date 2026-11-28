"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import { formatWeightKg } from "../../shared/lib/format";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Consignment = Record<string, unknown> & { id: string; status?: string };

export default function ConsignmentAdmin() {
  const [rows, setRows] = useState<Consignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Consignment[]>("/consignments"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل الأمانة");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function action(id: string, action: "list" | "settle") {
    try {
      await api.post(`/consignments/${id}/${action}`, {});
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تنفيذ عملية الأمانة");
    }
  }

  return (
    <AsyncBoundary loading={loading} error={error} empty={!loading && rows.length === 0}>
      <section className="panel table-panel">
        <div className="panel-title"><h2>البيع بالأمانة</h2><button className="primary" onClick={load}>تحديث</button></div>
        <DataTable headers={["رقم الأمانة", "الوزن", "الحالة", "رصيد الفلاح", "الإجراء"]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td><b>{row.id}</b></td>
              <td>{formatWeightKg(row.weightKg)}</td>
              <td><StateBadge value={row.status} /></td>
              <td className={row.balanceNegative === true ? "negative-balance" : ""}>{typeof row.balanceCents === "number" ? `${row.balanceCents / 100} $` : "—"}</td>
              <td className="user-actions">
                {row.status === "RECEIVED" && <button className="link" onClick={() => action(row.id, "list")}>عرض للبيع</button>}
                {row.status === "SOLD" && <button className="link" onClick={() => action(row.id, "settle")}>تسوية الأمانة</button>}
              </td>
            </tr>
          ))}
        </DataTable>
      </section>
    </AsyncBoundary>
  );
}

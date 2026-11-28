"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import { AsyncBoundary, DataTable } from "../../shared/ui";

type Log = Record<string, unknown> & { id: string };

export default function AuditAdmin() {
  const [rows, setRows] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [userId, setUserId] = useState("");
  const [entityType, setEntityType] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (userId) params.set("userId", userId);
    if (entityType) params.set("entityType", entityType);
    try {
      setRows(await api.get<Log[]>(`/audit-logs${params.size ? `?${params.toString()}` : ""}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل سجل التدقيق");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <AsyncBoundary loading={loading} error={error} empty={!loading && rows.length === 0}>
      <section className="panel table-panel">
        <div className="panel-title"><h2>سجل التدقيق للقراءة فقط</h2><button className="primary" onClick={load}>تحديث</button></div>
        <div className="filters">
          <label><input value={userId} onChange={(event) => setUserId(event.target.value)} placeholder="معرّف المستخدم" /></label>
          <label><input value={entityType} onChange={(event) => setEntityType(event.target.value)} placeholder="نوع السجل" /></label>
          <span />
          <button onClick={load}>تطبيق الفلاتر</button>
        </div>
        <DataTable headers={["التوقيت", "المستخدم", "الكيان", "قبل", "بعد"]}>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{String(row.createdAt ?? "—")}</td>
              <td>{String(row.userId ?? "—")}</td>
              <td>{String(row.entityType ?? "—")}</td>
              <td><code>{JSON.stringify(row.before ?? {})}</code></td>
              <td><code>{JSON.stringify(row.after ?? {})}</code></td>
            </tr>
          ))}
        </DataTable>
      </section>
    </AsyncBoundary>
  );
}

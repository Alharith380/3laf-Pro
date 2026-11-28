"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { AsyncBoundary, DataTable } from "../../shared/ui";

const reportNames = ["statements", "aging", "commissions", "shipments", "price-history", "settlement-summary"];

export default function ReportsAdmin() {
  const [dashboard, setDashboard] = useState<Record<string, unknown>>({});
  const [name, setName] = useState("statements");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [groupBy, setGroupBy] = useState("");
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadDashboard() {
    setLoading(true);
    setError("");
    try {
      setDashboard(await api.get<Record<string, unknown>>("/reports/dashboard"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل لوحة التقارير");
    } finally {
      setLoading(false);
    }
  }

  async function loadReport() {
    const params = new URLSearchParams();
    if (from) params.set("from", new Date(from).toISOString());
    if (to) params.set("to", new Date(to).toISOString());
    if (groupBy) params.set("groupBy", groupBy);
    setLoading(true);
    setError("");
    try {
      const data = await api.get<unknown>(`/reports/${name}${params.size ? `?${params.toString()}` : ""}`);
      setRows(Array.isArray(data) ? data as Record<string, unknown>[] : []);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل التقرير");
    } finally {
      setLoading(false);
    }
  }

  async function exportCsv() {
    try {
      const text = await api.download(`/reports/${name}/export?format=csv`);
      const blob = new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${name}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تصدير التقرير");
    }
  }

  useEffect(() => { void loadDashboard(); }, []);

  return (
    <AsyncBoundary loading={loading} error={error}>
      <section className="panel table-panel">
        <div className="page-heading"><h1>التقارير ولوحة التشغيل</h1><p>كل الأرقام تأتي من استجابة الباك دون حساب عرضي.</p></div>
        <div className="dashboard-stats">
          {[
            ["شحنات تنتظر الاعتماد", dashboard.pendingShipments],
            ["صفقات مفتوحة", dashboard.openDeals],
            ["إجمالي الأرصدة", dashboard.totalBalancesCents],
            ["ديون متأخرة", dashboard.overdueDebtsCents],
          ].map(([label, value]) => <button key={String(label)}><span>{String(label)}</span><strong>{typeof value === "number" ? formatMoneyCents(value) : String(value ?? "—")}</strong></button>)}
        </div>
        <div className="filters report-filters">
          <select value={name} onChange={(event) => setName(event.target.value)}>{reportNames.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
          <button onClick={loadReport}>عرض التقرير</button>
        </div>
        <label className="report-group"><span>التجميع</span><input value={groupBy} onChange={(event) => setGroupBy(event.target.value)} placeholder="day / month / party" /></label>
        {rows.length > 0 ? (
          <DataTable headers={Object.keys(rows[0]).slice(0, 8)}>
            {rows.map((row, index) => <tr key={index}>{Object.keys(rows[0]).slice(0, 8).map((key) => <td key={key}>{String(row[key] ?? "—")}</td>)}</tr>)}
          </DataTable>
        ) : <div className="empty">لا توجد بيانات للتقرير</div>}
        <button className="primary" onClick={exportCsv}>تصدير CSV</button>
      </section>
    </AsyncBoundary>
  );
}

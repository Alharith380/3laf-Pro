"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatWeightKg } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Delivery = Record<string, unknown> & { dealId: string; status?: string; autoConfirmAt?: string };

export default function DeliveryAdmin() {
  const [rows, setRows] = useState<Delivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Delivery | null>(null);
  const [reason, setReason] = useState("");
  const [dialog, setDialog] = useState<"confirm" | "load" | null>(null);
  const [loadedWeightKg, setLoadedWeightKg] = useState("");
  const [leftAt, setLeftAt] = useState("");
  const role = getCachedRole();

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<Delivery[]>("/delivery"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل التسليمات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function confirmOnBehalf(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await api.post(`/delivery/${selected.dealId}/confirm-on-behalf`, { reason });
      setDialog(null);
      setReason("");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تأكيد الاستلام نيابة");
    }
  }

  async function submitLoad(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await api.post(`/delivery/${selected.dealId}/load`, {
        loadedWeightKg: Number(loadedWeightKg),
        ...(leftAt ? { leftAt: new Date(leftAt).toISOString() } : {}),
      });
      setDialog(null);
      setLoadedWeightKg("");
      setLeftAt("");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تسجيل التحميل");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error} empty={!loading && rows.length === 0}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>التسليم والاستلام</h2><button className="primary" onClick={load}>تحديث</button></div>
          <DataTable headers={["الصفقة", "الوزن المحمّل", "الوزن المستلم", "التفاوت", "الحالة", "التأكيد التلقائي", "الإجراء"]}>
            {rows.map((delivery) => (
              <tr key={delivery.dealId}>
                <td><b>{delivery.dealId}</b></td>
                <td>{formatWeightKg(delivery.loadedWeightKg)}</td>
                <td>{formatWeightKg(delivery.receivedWeightKg)}</td>
                <td>{String(delivery.differenceKg ?? "—")}</td>
                <td><StateBadge value={delivery.status} /></td>
                <td>{String(delivery.autoConfirmAt ?? "—")}</td>
                <td className="user-actions">
                  {can(role, "load-delivery") && !delivery.loadedWeightKg && delivery.status !== "IN_DISPUTE" && <button className="link" onClick={() => { setSelected(delivery); setLoadedWeightKg(""); setLeftAt(""); setDialog("load"); }}>تحميل</button>}
                  {can(role, "confirm-delivery") && delivery.status !== "IN_DISPUTE" && <button className="link" onClick={() => { setSelected(delivery); setReason(""); setDialog("confirm"); }}>تأكيد نيابةً</button>}
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      </AsyncBoundary>
      {dialog && selected && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          {dialog === "confirm" ? (
            <form className="dialog" onSubmit={confirmOnBehalf}>
              <div className="dialog-title"><h2>تأكيد الاستلام نيابةً عن المجرشة</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
              <label>السبب مكتوب<textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
              <button className="primary" type="submit">تأكيد الاستلام</button>
            </form>
          ) : (
            <form className="dialog" onSubmit={submitLoad}>
              <div className="dialog-title"><h2>تسجيل تحميل الشحنة</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
              <label>الوزن المحمّل بالكيلوغرام<input value={loadedWeightKg} onChange={(event) => setLoadedWeightKg(event.target.value)} inputMode="numeric" required /></label>
              <label>وقت الانطلاق (اختياري)<input type="datetime-local" value={leftAt} onChange={(event) => setLeftAt(event.target.value)} /></label>
              <button className="primary" type="submit">تسجيل التحميل</button>
            </form>
          )}
        </div>
      )}
    </>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable } from "../../shared/ui";

type Commission = Record<string, unknown> & { id: string };
type RateVersion = Record<string, unknown> & { id?: string };

export default function CommissionsAdmin() {
  const [rows, setRows] = useState<Commission[]>([]);
  const [rates, setRates] = useState<Record<string, unknown>>({});
  const [history, setHistory] = useState<RateVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(false);
  const [brokerageBps, setBrokerageBps] = useState("200");
  const [consignmentBps, setConsignmentBps] = useState("700");
  const [collectorBps, setCollectorBps] = useState("100");
  const role = getCachedRole();

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [commissions, currentRates] = await Promise.all([
        api.get<Commission[]>("/commissions"),
        api.get<Record<string, unknown>>("/commissions/rates"),
      ]);
      setRows(commissions);
      setRates(currentRates);
      if (can(role, "view-rate-history")) {
        setHistory(await api.get<RateVersion[]>("/commissions/rates/history"));
      }
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل العمولات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function update(event: FormEvent) {
    event.preventDefault();
    try {
      await api.patch("/commissions/rates", {
        brokerageBps: Number(brokerageBps),
        consignmentBps: Number(consignmentBps),
        collectorBps: Number(collectorBps),
        validFrom: new Date().toISOString(),
      });
      setDialog(false);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحديث نسب العمولة");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>العمولات والنسب المعتمدة</h2>{can(role, "update-commission-rate") && <button className="primary" onClick={() => setDialog(true)}>تحديث النسب</button>}</div>
          <div className="note">الوساطة {String(rates.brokerageBps ?? 200)} bps · الأمانة {String(rates.consignmentBps ?? 700)} bps · الحالب {String(rates.collectorBps ?? 100)} bps</div>
          <DataTable headers={["رقم العمولة", "النوع", "المبلغ", "المرجع", "التوقيت"]}>
            {rows.map((row) => (
              <tr key={row.id}><td><b>{row.id}</b></td><td>{String(row.type ?? "—")}</td><td>{String(row.amountCents ?? "—")}</td><td>{String(row.reference ?? "—")}</td><td>{String(row.createdAt ?? "—")}</td></tr>
            ))}
          </DataTable>
        </section>
        {can(role, "view-rate-history") && (
          <section className="panel table-panel">
            <div className="panel-title"><h2>سجل النسب</h2><small>النسخ السابقة لا تمس الصفقات القائمة.</small></div>
            {history.length ? (
              <DataTable headers={["الوساطة bps", "الأمانة bps", "الحالب bps", "سارية من", "سارية حتى"]}>
                {history.map((version, index) => (
                  <tr key={String(version.id ?? index)}>
                    <td>{String(version.brokerageBps ?? "—")}</td>
                    <td>{String(version.consignmentBps ?? "—")}</td>
                    <td>{String(version.collectorBps ?? "—")}</td>
                    <td>{String(version.validFrom ?? "—")}</td>
                    <td>{String(version.validTo ?? "مفتوحة")}</td>
                  </tr>
                ))}
              </DataTable>
            ) : <div className="empty">لا توجد نسخ سابقة</div>}
          </section>
        )}
      </AsyncBoundary>
      {dialog && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(false); }}>
          <form className="dialog" onSubmit={update}>
            <div className="dialog-title"><h2>تحديث نسب العمولة</h2><button type="button" className="link" onClick={() => setDialog(false)}>إغلاق</button></div>
            <label>عمولة الوساطة bps<input value={brokerageBps} onChange={(event) => setBrokerageBps(event.target.value)} inputMode="numeric" /></label>
            <label>عمولة الأمانة bps<input value={consignmentBps} onChange={(event) => setConsignmentBps(event.target.value)} inputMode="numeric" /></label>
            <label>عمولة الحالب bps<input value={collectorBps} onChange={(event) => setCollectorBps(event.target.value)} inputMode="numeric" /></label>
            <button className="primary" type="submit">اعتماد النسب</button>
          </form>
        </div>
      )}
    </>
  );
}

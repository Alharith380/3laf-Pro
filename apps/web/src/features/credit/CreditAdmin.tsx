"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { cachedRole } from "../../shared/lib/session";
import { Icon } from "../../shared/ui/Icon";
import { AdminPageHeading as PageHeading, AdminStatCards as StatCards, AdminStatus as Status, textValue, type ApiRecord } from "../../shared/ui/admin-parts";
import { DataTable } from "../../shared/ui/Surface";
import { PAGES as pages } from "../../shared/shell/admin-page-details";

type CreditRecord = ApiRecord & {
  crusherId?: string;
  crusherName?: string;
  limitCents?: number;
  usedCents?: number;
  remainingCents?: number;
  exposureCents?: number;
  exposureCapCents?: number;
  status?: string;
};

export function CreditAdmin({ notify }: { notify: (message: string) => void }) {
  const [records, setRecords] = useState<CreditRecord[]>([]);
  const [selected, setSelected] = useState<CreditRecord | null>(null);
  const [limitCents, setLimitCents] = useState("");
  const [dialog, setDialog] = useState(false);
  const role = cachedRole();
  const canSetLimit = role === "OWNER";
  const canFreeze = role === "OWNER" || role === "FINANCE_MANAGER";

  async function load() {
    try {
      const data = await api.get<unknown>("/credit");
      setRecords(Array.isArray(data) ? data as CreditRecord[] : []);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل بيانات الائتمان");
    }
  }

  useEffect(() => { void load(); }, []);

  async function saveLimit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    if (!Number.isSafeInteger(Number(limitCents)) || Number(limitCents) < 0) {
      notify("السقف بالسنت يجب أن يكون عدداً صحيحاً غير سالب");
      return;
    }
    try {
      await api.patch(`/credit/${selected.crusherId}`, { limitCents: Number(limitCents) });
      notify("تم تحديث سقف الائتمان");
      setDialog(false);
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحديث السقف");
    }
  }

  async function freeze(record: CreditRecord) {
    try {
      await api.post(`/credit/${record.crusherId}/freeze`);
      notify("تم تجميد الحساب المتأخر");
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تجميد الحساب");
    }
  }

  return (
    <>
      <PageHeading page={pages.credit} />
      <section className="panel table-panel">
        <div className="panel-title"><h2>سقوف وتعرض المجارش</h2></div>
        <DataTable headers={["المجرشة", "السقف", "المستخدم", "المتبقي", "التعرض الكلي", "الحالة", "الإجراء"]}>
          {records.map((record) => <tr key={record.crusherId ?? textValue(record.crusherName)}><td><b>{textValue(record.crusherName ?? record.crusherId)}</b></td><td>{typeof record.limitCents === "number" ? `${(record.limitCents / 100).toFixed(2)} $` : "—"}</td><td>{typeof record.usedCents === "number" ? `${(record.usedCents / 100).toFixed(2)} $` : "—"}</td><td>{typeof record.remainingCents === "number" ? `${(record.remainingCents / 100).toFixed(2)} $` : "—"}</td><td>{typeof record.exposureCents === "number" ? `${(record.exposureCents / 100).toFixed(2)} $` : "—"}{typeof record.exposureCapCents === "number" ? ` / ${(record.exposureCapCents / 100).toFixed(2)} $` : ""}</td><td><Status>{textValue(record.status)}</Status></td><td className="user-actions">{canSetLimit && <button className="link" onClick={() => { setSelected(record); setLimitCents(String(record.limitCents ?? 0)); setDialog(true); }}>تعديل السقف</button>}{canFreeze && <button className="link danger-link" onClick={() => freeze(record)}>تجميد</button>}</td></tr>)}
        </DataTable>
        {!records.length && <div className="empty">لا توجد مجارش مسجلة</div>}
      </section>
      {dialog && selected && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(false); }}><form className="dialog" onSubmit={saveLimit}>
        <div className="dialog-title"><h2>تعديل سقف الائتمان</h2><button type="button" className="link" onClick={() => setDialog(false)}>إغلاق</button></div>
        <label>السقف بالسنت<input value={limitCents} onChange={(event) => setLimitCents(event.target.value)} inputMode="numeric" required /></label>
        <button className="primary" type="submit">حفظ السقف</button>
      </form></div>}
    </>
  );
}

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { cachedRole } from "../../shared/lib/session";
import { Icon } from "../../shared/ui/Icon";
import { AdminPageHeading as PageHeading, AdminStatus as Status, textValue, type ApiRecord } from "../../shared/ui/admin-parts";
import { DataTable } from "../../shared/ui/Surface";
import { PAGES as pages } from "../../shared/shell/admin-page-details";

type PolicyRecord = ApiRecord & { key: string; valueJson: unknown; validFrom: string; validTo?: string | null };

export function SettingsAdmin({ notify }: { notify: (message: string) => void }) {
  const [policies, setPolicies] = useState<PolicyRecord[]>([]);
  const [keyFilter, setKeyFilter] = useState("");
  const [at, setAt] = useState("");
  const [dialog, setDialog] = useState(false);
  const [key, setKey] = useState("");
  const [valueJson, setValueJson] = useState("{}");
  const [validFrom, setValidFrom] = useState("");
  const [validTo, setValidTo] = useState("");
  const owner = cachedRole() === "OWNER";

  async function load() {
    const params = new URLSearchParams();
    if (keyFilter) params.set("key", keyFilter);
    if (at) params.set("at", at);
    try {
      const data = await api.get<unknown>(`/settings/policies${params.size ? `?${params.toString()}` : ""}`);
      setPolicies(Array.isArray(data) ? data as PolicyRecord[] : []);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل السياسات");
    }
  }

  useEffect(() => { void load(); }, []);

  async function createPolicy(event: FormEvent) {
    event.preventDefault();
    let parsed: unknown;
    try {
      parsed = JSON.parse(valueJson);
    } catch {
      notify("قيمة السياسة يجب أن تكون JSON صالحاً");
      return;
    }
    try {
      await api.post("/settings/policies", {
        key,
        valueJson: parsed,
        validFrom: validFrom ? new Date(validFrom).toISOString() : new Date().toISOString(),
        ...(validTo ? { validTo: new Date(validTo).toISOString() } : {}),
      });
      notify("تمت إضافة نسخة سياسة جديدة");
      setDialog(false);
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر حفظ السياسة");
    }
  }

  return (
    <>
      <PageHeading page={pages.settings} />
      <section className="panel table-panel">
        <div className="panel-title"><h2>السياسات النافذة</h2>{owner && <button className="primary" onClick={() => { setKey(""); setValueJson("{}"); setValidFrom(""); setValidTo(""); setDialog(true); }}>＋ إضافة سياسة</button>}</div>
        <div className="filters">
          <label><Icon name="search" size={16} /><input value={keyFilter} onChange={(event) => setKeyFilter(event.target.value)} placeholder="تصفية بالمفتاح" /></label>
          <label><input type="datetime-local" value={at} onChange={(event) => setAt(event.target.value)} /></label>
          <span />
          <button onClick={load}>تطبيق الفلاتر</button>
        </div>
        <DataTable headers={["المفتاح", "القيمة JSON", "يبدأ نفاذه", "ينتهي نفاذه"]}>
          {policies.map((policy, index) => <tr key={`${policy.key}-${policy.validFrom}-${index}`}><td><b>{policy.key}</b></td><td><code>{JSON.stringify(policy.valueJson)}</code></td><td>{textValue(policy.validFrom)}</td><td>{textValue(policy.validTo)}</td></tr>)}
        </DataTable>
        {!policies.length && <div className="empty">لا توجد سياسات مطابقة</div>}
      </section>
      {dialog && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(false); }}><form className="dialog" onSubmit={createPolicy}>
        <div className="dialog-title"><h2>إضافة نسخة سياسة</h2><button type="button" className="link" onClick={() => setDialog(false)}>إغلاق</button></div>
        <label>مفتاح السياسة<input value={key} onChange={(event) => setKey(event.target.value)} required /></label>
        <label>القيمة JSON<textarea value={valueJson} onChange={(event) => setValueJson(event.target.value)} required /></label>
        <label>يبدأ نفاذه في UTC / التاريخ المحلي<input type="datetime-local" value={validFrom} onChange={(event) => setValidFrom(event.target.value)} /></label>
        <label>ينتهي نفاذه في UTC / اختياري<input type="datetime-local" value={validTo} onChange={(event) => setValidTo(event.target.value)} /></label>
        <button className="primary" type="submit">حفظ السياسة</button>
      </form></div>}
    </>
  );
}

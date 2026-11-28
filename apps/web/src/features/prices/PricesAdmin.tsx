"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { cachedRole } from "../../shared/lib/session";
import { Icon } from "../../shared/ui/Icon";
import { AdminPageHeading as PageHeading, AdminStatus as Status, textValue, type ApiRecord } from "../../shared/ui/admin-parts";
import { DataTable } from "../../shared/ui/Surface";
import { PAGES as pages } from "../../shared/shell/admin-page-details";
import type { MaterialRecord, PriceRecord } from "../materials/types";

export function PricesAdmin({ notify }: { notify: (message: string) => void }) {
  const [rows, setRows] = useState<PriceRecord[]>([]);
  const [history, setHistory] = useState<ApiRecord[]>([]);
  const [trend, setTrend] = useState<ApiRecord[]>([]);
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [materialId, setMaterialId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [priceCents, setPriceCents] = useState("30000");
  const owner = cachedRole() === "OWNER";

  async function loadPrices() {
    try {
      const [priceData, materialData] = await Promise.all([
        api.get<unknown>("/prices"),
        api.get<unknown>("/materials?status=ACTIVE"),
      ]);
      setRows(Array.isArray(priceData) ? priceData as PriceRecord[] : []);
      setMaterials(Array.isArray(materialData) ? materialData as MaterialRecord[] : []);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل الأسعار");
    }
  }

  useEffect(() => { void loadPrices(); }, []);

  async function approvePrice() {
    if (!materialId || !gradeId) {
      notify("اختر المادة والدرجة قبل الاعتماد");
      return;
    }
    if (!Number.isSafeInteger(Number(priceCents)) || Number(priceCents) < 0) {
      notify("السعر بالسنت يجب أن يكون عدداً صحيحاً");
      return;
    }
    try {
      await api.post("/prices", { materialId, gradeId, priceCents: Number(priceCents) });
      notify("تم اعتماد السعر ونشره");
      await loadPrices();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر اعتماد السعر");
    }
  }

  async function loadMarketData() {
    if (!materialId && !gradeId) {
      notify("اختر المادة والدرجة لعرض السجل واتجاه السعر");
      return;
    }
    const params = new URLSearchParams();
    if (materialId) params.set("materialId", materialId);
    if (gradeId) params.set("gradeId", gradeId);
    try {
      const [historyData, trendData] = await Promise.all([
        api.get<unknown>(`/prices/history?${params.toString()}`),
        api.get<unknown>(`/prices/trend?${params.toString()}`),
      ]);
      setHistory(Array.isArray(historyData) ? historyData as ApiRecord[] : []);
      setTrend(Array.isArray(trendData) ? trendData as ApiRecord[] : []);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل سجل الأسعار");
    }
  }

  const selectedMaterial = materials.find((item) => item.id === materialId);

  return (
    <>
      <PageHeading page={pages.prices} />
      <div className="note pricing-note">● الأسعار المعتمدة بالسنت للدولار للطن الواحد <span>لا يؤثر اعتماد سعر جديد على الصفقات السابقة</span></div>
      <div className="price-layout">
        <section className="panel price-table"><h2>نشرة أسعار الجملة</h2><small>طن / USD</small>
          <DataTable headers={["المادة", "الدرجة", "السعر المعتمد", "صلاحية الاعتماد"]}>
            {rows.map((row) => <tr key={`${row.materialId}-${row.gradeId ?? row.grade}`}><td><b>{textValue(row.materialName ?? row.materialId)}</b></td><td>{textValue(row.gradeName ?? row.grade)}</td><td>{typeof row.priceCents === "number" ? `${(row.priceCents / 100).toFixed(2)} $` : "—"}</td><td>{textValue(row.validFrom)}{row.validTo ? ` ← ${textValue(row.validTo)}` : ""}</td></tr>)}
          </DataTable>
          {!rows.length && <div className="empty">لا توجد أسعار معتمدة</div>}
        </section>
        {owner && <section className="panel price-form"><h2>اعتماد سعر جديد</h2>
          <label>المادة<select value={materialId} onChange={(event) => { setMaterialId(event.target.value); setGradeId(""); }}><option value="">اختر المادة</option>{materials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>الدرجة<select value={gradeId} onChange={(event) => setGradeId(event.target.value)}><option value="">اختر الدرجة</option>{selectedMaterial?.grades?.map((grade) => <option key={textValue(grade.id)} value={textValue(grade.id)}>{textValue(grade.name ?? grade.id)}</option>)}</select></label>
          <label>السعر بالسنت للدولار للطن<input value={priceCents} onChange={(event) => setPriceCents(event.target.value)} inputMode="numeric" /></label>
          <button className="primary" onClick={approvePrice}>اعتماد ونشر السعر</button>
          <button className="secondary" onClick={loadMarketData}>عرض السجل واتجاه السعر</button>
        </section>}
      </div>
      <div className="dashboard-grid">
        <section className="panel"><h2>سجل تغييرات السعر</h2>{history.length ? <DataTable headers={["السعر", "من", "إلى", "التوقيت"]}>{history.map((item, index) => <tr key={index}><td>{typeof item.priceCents === "number" ? `${(Number(item.priceCents) / 100).toFixed(2)} $` : "—"}</td><td>{textValue(item.validFrom)}</td><td>{textValue(item.validTo)}</td><td>{textValue(item.approvedAt)}</td></tr>)}</DataTable> : <p className="market-empty">اختر مادة ودرجة لعرض سجل التغييرات.</p>}</section>
        <section className="panel"><h2>اتجاه السعر عبر الزمن</h2>{trend.length ? <div className="trend-list">{trend.map((item, index) => <div key={index}><span>{textValue(item.date ?? item.validFrom)}</span><b>{typeof item.priceCents === "number" ? `${(Number(item.priceCents) / 100).toFixed(2)} $` : "—"}</b></div>)}</div> : <p className="market-empty">اختر مادة ودرجة لعرض الاتجاه.</p>}</section>
      </div>
    </>
  );
}

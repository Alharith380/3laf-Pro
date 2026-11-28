"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { cachedRole } from "../../shared/lib/session";
import { Icon } from "../../shared/ui/Icon";
import { AdminPageHeading as PageHeading, AdminStatCards as StatCards, AdminStatus as Status, textValue, type ApiRecord } from "../../shared/ui/admin-parts";
import { DataTable } from "../../shared/ui/Surface";
import { PAGES as pages } from "../../shared/shell/admin-page-details";
import type { MaterialRecord } from "./types";

export function MaterialsAdmin({ notify }: { notify: (message: string) => void }) {
  const [materials, setMaterials] = useState<MaterialRecord[]>([]);
  const [dialog, setDialog] = useState<"material" | "grade" | "edit-material" | "edit-grade" | null>(null);
  const [selected, setSelected] = useState<MaterialRecord | null>(null);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("TON");
  const [status, setStatus] = useState("ACTIVE");
  const [gradeName, setGradeName] = useState("FIRST");
  const [cleanliness, setCleanliness] = useState("CLEAN");
  const [gradeId, setGradeId] = useState("");
  const owner = cachedRole() === "OWNER";

  async function load() {
    try {
      const data = await api.get<unknown>("/materials?status=");
      setMaterials(Array.isArray(data) ? data as MaterialRecord[] : []);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل المواد");
    }
  }

  useEffect(() => { void load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (dialog === "material") {
        await api.post<unknown>("/materials", { name, unit });
        notify("تمت إضافة المادة");
      } else if (dialog === "edit-material" && selected) {
        await api.patch<unknown>(`/materials/${selected.id}`, { name, status });
        notify("تم تعديل المادة");
      } else if (dialog === "edit-grade" && selected && gradeId) {
        await api.patch<unknown>(`/materials/${selected.id}/grades/${gradeId}`, { name: gradeName, cleanliness });
        notify("تم تعديل الدرجة");
      } else if (selected) {
        await api.post<unknown>(`/materials/${selected.id}/grades`, { name: gradeName, cleanliness });
        notify("تمت إضافة الدرجة");
      }
      setDialog(null);
      setName("");
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر حفظ البيانات");
    }
  }

  return (
    <>
      <PageHeading page={pages.materials} />
      <StatCards stats={[["المواد الفعّالة", String(materials.filter((item) => item.status !== "INACTIVE").length)], ["إجمالي الدرجات", String(materials.reduce((sum, item) => sum + (item.grades?.length ?? 0), 0))], ["الوحدة المعتمدة", "طن (TON)"]]} />
      <section className="panel table-panel">
        <div className="panel-title"><h2>سجل المواد والدرجات</h2>{owner && <button className="primary" onClick={() => { setName(""); setUnit("TON"); setStatus("ACTIVE"); setDialog("material"); }}>＋ إضافة مادة</button>}</div>
        <DataTable headers={["المادة", "الوحدة", "الحالة", "الدرجات", "الإجراء"]}>
          {materials.map((material) => <tr key={material.id}><td><b>{material.name}</b></td><td>{material.unit ?? "TON"}</td><td><Status>{material.status ?? "ACTIVE"}</Status></td><td>{material.grades?.map((grade) => String(grade.name ?? grade.id)).join(" · ") || "—"}</td><td className="user-actions">{owner && <button className="link" onClick={() => { setSelected(material); setName(material.name); setStatus(material.status ?? "ACTIVE"); setDialog("edit-material"); }}>تعديل المادة</button>}{owner && <button className="link" onClick={() => { setSelected(material); setGradeName("FIRST"); setCleanliness("CLEAN"); setDialog("grade"); }}>إضافة درجة</button>}{owner && Boolean(material.grades?.length) && <button className="link" onClick={() => { setSelected(material); const first = material.grades?.[0]; setGradeId(String(first?.id ?? "")); setGradeName(String(first?.name ?? "FIRST")); setCleanliness(String(first?.cleanliness ?? "CLEAN")); setDialog("edit-grade"); }}>تعديل درجة</button>}</td></tr>)}
        </DataTable>
        {!materials.length && <div className="empty">لا توجد مواد مسجلة</div>}
      </section>
      {dialog && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}><form className="dialog" onSubmit={submit}>
        <div className="dialog-title"><h2>{dialog === "material" ? "إضافة مادة" : dialog === "edit-material" ? `تعديل ${selected?.name ?? ""}` : dialog === "edit-grade" ? `تعديل درجة في ${selected?.name ?? ""}` : `إضافة درجة لـ ${selected?.name ?? ""}`}</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
        {(dialog === "material" || dialog === "edit-material") ? <>
          <label>اسم المادة<input value={name} onChange={(event) => setName(event.target.value)} required /></label>
          {dialog === "material" && <label>الوحدة<select value={unit} onChange={(event) => setUnit(event.target.value)}><option value="TON">TON</option></select></label>}
          <label>الحالة<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="ACTIVE">ACTIVE</option><option value="INACTIVE">INACTIVE</option></select></label>
        </> : <>
          {dialog === "edit-grade" && <label>الدرجة<select value={gradeId} onChange={(event) => { setGradeId(event.target.value); const grade = selected?.grades?.find((item) => String(item.id) === event.target.value); if (grade) { setGradeName(String(grade.name ?? "FIRST")); setCleanliness(String(grade.cleanliness ?? "CLEAN")); } }}>{selected?.grades?.map((grade) => <option key={String(grade.id)} value={String(grade.id)}>{String(grade.name ?? grade.id)}</option>)}</select></label>}
          <label>اسم الدرجة<select value={gradeName} onChange={(event) => setGradeName(event.target.value)}><option value="FIRST">FIRST</option><option value="SECOND">SECOND</option><option value="THIRD">THIRD</option></select></label>
          <label>نظافة الدرجة<select value={cleanliness} onChange={(event) => setCleanliness(event.target.value)}><option value="NONE">NONE</option><option value="CLEAN">CLEAN</option><option value="ACCEPTABLE">ACCEPTABLE</option></select></label>
        </>}
        <button className="primary" type="submit">حفظ</button>
      </form></div>}
    </>
  );
}

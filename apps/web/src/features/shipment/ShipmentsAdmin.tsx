"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { viewPartyName } from "../audit/application/use-name-view";
import { Icon } from "../../shared/ui/Icon";
import { AdminPageHeading as PageHeading, AdminStatCards as StatCards, AdminStatus as Status, textValue, type ApiRecord } from "../../shared/ui/admin-parts";
import { DataTable } from "../../shared/ui/Surface";
import { PAGES as pages } from "../../shared/shell/admin-page-details";

type ShipmentRecord = ApiRecord & {
  id: string;
  status?: string;
  traderName?: string;
  traderLabel?: string;
  material?: ApiRecord | string;
  grade?: string;
  expectedWeightKg?: number;
  weightKg?: number;
  deliveryZone?: string;
  origin?: string;
  verification?: ApiRecord;
};

export function ShipmentsAdmin({ notify }: { notify: (message: string) => void }) {
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [expiring, setExpiring] = useState<ShipmentRecord[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [dialog, setDialog] = useState<"review" | "override" | "cancel" | "relist" | "details" | null>(null);
  const [selected, setSelected] = useState<ShipmentRecord | null>(null);
  const [decision, setDecision] = useState("APPROVE");
  const [reason, setReason] = useState("");

  async function load(statusOverride?: string) {
    setLoading(true);
    const params = new URLSearchParams();
    const selectedStatus = statusOverride ?? status;
    if (selectedStatus) params.set("status", selectedStatus);
    try {
      const [shipmentData, expiringData] = await Promise.all([
        api.get<unknown>(`/shipments${params.size ? `?${params.toString()}` : ""}`),
        api.get<unknown>("/shipments/expiring"),
      ]);
      setShipments(Array.isArray(shipmentData) ? shipmentData as ShipmentRecord[] : []);
      setExpiring(Array.isArray(expiringData) ? expiringData as ShipmentRecord[] : []);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل الشحنات");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function openDetails(shipment: ShipmentRecord) {
    setSelected(shipment);
    try {
      const detail = await api.get<ShipmentRecord>(`/shipments/${shipment.id}`);
      const partyId = String(detail.traderId ?? detail.traderName ?? "");
      if (partyId) await viewPartyName(partyId, "عرض هوية الطرف من تفاصيل الشحنة");
      setSelected(detail);
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تحميل تفاصيل الشحنة");
    }
    setDialog("details");
  }

  async function submitAction(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    if ((dialog === "review" && !reason.trim()) || ((dialog === "override" || dialog === "cancel" || dialog === "relist") && !reason.trim())) {
      notify("السبب مكتوب إلزامي لهذه العملية");
      return;
    }
    try {
      if (dialog === "review") {
        await api.post(`/shipments/${selected.id}/review`, { decision, reason });
        notify(decision === "APPROVE" ? "تم اعتماد الشحنة للمراجعة" : "تم رفض الشحنة");
      } else if (dialog === "override") {
        await api.post(`/shipments/${selected.id}/verify-override`, { reason });
        notify("تم تجاوز التحقق الخارجي");
      } else if (dialog === "cancel") {
        await api.post(`/shipments/${selected.id}/cancel`, { reason });
        notify("تم إلغاء الشحنة");
      } else if (dialog === "relist") {
        await api.post(`/shipments/${selected.id}/relist`, { reason });
        notify("تمت إعادة عرض الشحنة وبدء مهلة 72 ساعة");
      }
      setDialog(null);
      setReason("");
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر تنفيذ العملية");
    }
  }

  async function listShipment(shipment: ShipmentRecord) {
    try {
      await api.post(`/shipments/${shipment.id}/list`);
      notify("تم إدراج الشحنة في السوق");
      await load();
    } catch (caught) {
      notify(caught instanceof Error ? caught.message : "تعذر إدراج الشحنة");
    }
  }

  const rows = shipments.filter((shipment) => {
    const material = typeof shipment.material === "object" ? shipment.material : null;
    const searchable = `${shipment.id} ${textValue(shipment.traderName)} ${textValue(shipment.traderLabel)} ${textValue(shipment.deliveryZone ?? shipment.origin)} ${textValue(material?.name)} ${textValue(shipment.status)}`;
    return searchable.toLowerCase().includes(query.toLowerCase());
  });

  return (
    <>
      <PageHeading page={pages.shipments} />
      <StatCards stats={[
        ["قيد المراجعة", String(shipments.filter((item) => item.status === "REGISTERED").length)],
        ["معتمدة", String(shipments.filter((item) => item.status === "APPROVED" || item.status === "LISTED").length)],
        ["تقترب من الانتهاء", String(expiring.length)],
      ]} />
      <section className="panel table-panel">
        <div className="panel-title"><h2>سجل الشحنات والتحقق</h2><button className="primary" onClick={() => void load()} disabled={loading}>{loading ? "جارٍ التحميل..." : "تحديث القائمة"}</button></div>
        <div className="tabs">
          {[
            ["", "الكل"],
            ["REGISTERED", "مسجّلة"],
            ["APPROVED", "معتمدة"],
            ["LISTED", "معروضة"],
            ["BOOKED", "محجوزة"],
            ["IN_TRANSIT", "في النقل"],
            ["DELIVERED", "تم التسليم"],
            ["EXPIRED", "منتهية"],
            ["RELIST_REQUESTED", "إعادة عرض"],
            ["CANCELLED", "ملغاة"],
          ].map(([value, label]) => (
            <button
              key={value || "all"}
              className={status === value ? "selected" : ""}
              onClick={() => {
                setStatus(value);
                void load(value);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="filters"><label><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث برقم الشحنة أو المنطقة" /></label><span /><span /><button onClick={() => void load()}>تطبيق الفلاتر</button></div>
        <DataTable headers={["رقم الشحنة", "المادة", "الكمية المتوقعة", "منطقة التسليم", "التحقق", "الحالة", "الإجراء"]}>
          {rows.map((shipment) => {
            const verificationStatus = textValue(shipment.verification?.status, "NOT_CHECKED");
            const material = typeof shipment.material === "object" ? shipment.material : null;
            return <tr key={shipment.id}><td><b>{shipment.id}</b></td><td>{textValue(material?.name ?? shipment.grade, "—")}</td><td>{typeof (shipment.expectedWeightKg ?? shipment.weightKg) === "number" ? `${((shipment.expectedWeightKg ?? shipment.weightKg ?? 0) / 1000).toFixed(1)} طن` : "—"}</td><td>{textValue(shipment.deliveryZone ?? shipment.origin)}</td><td><Status>{verificationStatus}</Status></td><td><Status>{textValue(shipment.status)}</Status></td><td className="user-actions">
              <button className="link" onClick={() => openDetails(shipment)}>تفاصيل</button>
              {shipment.status === "REGISTERED" && <button className="link" onClick={() => { setSelected(shipment); setDecision("APPROVE"); setReason(""); setDialog("review"); }}>اعتماد / رفض</button>}
              {(shipment.status === "APPROVED" || shipment.status === "REGISTERED") && ["MISMATCH", "NOT_FOUND", "UNAVAILABLE"].includes(verificationStatus) && <button className="link danger-link" onClick={() => { setSelected(shipment); setReason(""); setDialog("override"); }}>تجاوز التحقق</button>}
              {shipment.status === "APPROVED" && ["VERIFIED", "OVERRIDE"].includes(verificationStatus) && <button className="link" onClick={() => listShipment(shipment)}>إدراج للسوق</button>}
              {shipment.status === "RELIST_REQUESTED" && <button className="link" onClick={() => { setSelected(shipment); setReason(""); setDialog("relist"); }}>اعتماد إعادة العرض</button>}
              {["REGISTERED", "APPROVED", "LISTED"].includes(textValue(shipment.status)) && <button className="link danger-link" onClick={() => { setSelected(shipment); setReason(""); setDialog("cancel"); }}>إلغاء</button>}
            </td></tr>;
          })}
        </DataTable>
        {!rows.length && <div className="empty">لا توجد شحنات مطابقة</div>}
      </section>

      {!!expiring.length && <section className="panel audit"><h2>شحنات تقترب من انتهاء مهلة العرض</h2><p>{expiring.map((item) => item.id).join(" · ")}</p></section>}

      {dialog && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}><form className="dialog" onSubmit={submitAction}>
        <div className="dialog-title"><h2>{dialog === "details" ? "تفاصيل الشحنة" : dialog === "review" ? "اعتماد أو رفض الشحنة" : dialog === "override" ? "تجاوز التحقق الخارجي" : dialog === "relist" ? "اعتماد إعادة العرض" : "إلغاء الشحنة"}</h2><button type="button" className="link" onClick={() => setDialog(null)}>إغلاق</button></div>
        {dialog === "details" && selected && <div className="shipment-details">
          <p><b>رقم الشحنة:</b> {selected.id}</p>
          <p><b>الحالة:</b> {textValue(selected.status)}</p>
          <p><b>معرّف التاجر الوصفي:</b> {textValue(selected.traderLabel ?? selected.traderName)}</p>
          <p><b>التحقق:</b> {textValue(selected.verification?.status)}</p>
          <p><b>منطقة التسليم:</b> {textValue(selected.deliveryZone ?? selected.origin)}</p>
          {typeof (selected.expectedWeightKg ?? selected.weightKg) === "number" && <p><b>الكمية المتوقعة:</b> {((selected.expectedWeightKg ?? selected.weightKg ?? 0) / 1000).toFixed(1)} طن</p>}
        </div>}
        {dialog === "review" && <label>القرار<select value={decision} onChange={(event) => setDecision(event.target.value)}><option value="APPROVE">APPROVE</option><option value="REJECT">REJECT</option></select></label>}
        {dialog !== "details" && <label>السبب المكتوب<textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></label>}
        {dialog !== "details" && <button className="primary" type="submit">تأكيد العملية</button>}
      </form></div>}
    </>
  );
}

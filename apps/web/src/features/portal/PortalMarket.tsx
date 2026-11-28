"use client";

import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, DetailDialog, errorMessage, PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";

export default function PortalMarket({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/market");
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const [selected, setSelected] = useState<ApiRow | null>(null);
  const [terms, setTerms] = useState("CASH");

  async function openDetail(row: ApiRow) {
    try { setDetail(await api.get<ApiRow>(`/market/${row.id}`)); }
    catch (caught) { setError(errorMessage(caught, "تعذر تحميل تفاصيل الشحنة")); }
  }

  async function book(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      if (terms === "CARD") {
        const result = await api.post<{ url?: string; id: string }>(
          "/payments/checkout",
          { shipmentId: selected.id },
          globalThis.crypto?.randomUUID?.(),
        );
        if (result.id) sessionStorage.setItem("pendingCheckoutId", result.id);
        if (result.url) {
          window.location.href = result.url;
          return;
        }
        notify("تم إنشاء جلسة الدفع، لكن رابط Stripe غير متاح حالياً");
        return;
      }
      // First-booking-wins: a stable key makes a retried click safe.
      const result = await api.post<{ dealId: string; status: string; lockedPriceCents: number }>(
        "/deals/book", { shipmentId: selected.id, paymentTerms: terms }, globalThis.crypto?.randomUUID?.(),
      );
      notify(`تم حجز الشحنة — الصفقة ${result.dealId} بانتظار الاعتماد`);
      setSelected(null);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر حجز الشحنة")); }
  }

  return (
    <>
      <PortalPanel title="السوق" note="شحنات مُدرجة وجاهزة للحجز؛ الأسعار المعروضة هي أسعار البائع عند الإدراج."
        action={portalCan(role, "book-deal") && <span className="note">الحجز متاح لك</span>}>
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل السوق...</div> : (
          <PortalTableRows rows={rows} columns={["id", "material", "expectedWeightKg", "deliveryZone", "listedAt", "expiresAt"]}
            actions={(row) => (
              <>
                <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>
                {portalCan(role, "book-deal") && <button className="link" onClick={() => { setSelected(row); setTerms("CASH"); }}>حجز الشحنة</button>}
              </>
            )} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل الشحنة المعروضة" record={detail} onClose={() => setDetail(null)} />
      {selected && (
        <ActionDialog title="حجز الشحنة" onClose={() => setSelected(null)} onSubmit={book} submitLabel="تأكيد الحجز">
          <div className="auth-warning">يُثبَّت السعر والوزن لحظة الحجز، وتخضع الصفقة لاعتماد الإدارة. الحجز الأول هو الفائز.</div>
          <div className="note">الشحنة: {String(selected.id)}</div>
          <label>شروط الدفع<select value={terms} onChange={(event) => setTerms(event.target.value)}>
            <option value="CASH">نقداً</option>
            {role === "CRUSHER" && <option value="CREDIT">بالأمانة (ائتمان)</option>}
            {["FARMER", "TRADER", "INVESTOR", "CRUSHER"].includes(role ?? "") && <option value="CARD">بطاقة (Stripe Checkout)</option>}
          </select></label>
        </ActionDialog>
      )}
    </>
  );
}

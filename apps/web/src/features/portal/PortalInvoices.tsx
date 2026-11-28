"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "../../lib/api";
import { DetailDialog, errorMessage, PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";

type CheckoutStatus = { id: string; status: string; amountCents?: number | string; dealId?: string | null; invoiceId?: string | null; failureReason?: string | null; url?: string };

export default function PortalInvoices({ notify }: { notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/invoices");
  const [detail, setDetail] = useState<ApiRow | null>(null);
  const searchParams = useSearchParams();
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<CheckoutStatus | null>(null);

  useEffect(() => {
    const fromQuery = searchParams.get("checkoutId") || searchParams.get("session_id");
    const fromStorage = typeof window !== "undefined" ? sessionStorage.getItem("pendingCheckoutId") : null;
    setCheckoutId(fromQuery || fromStorage);
  }, [searchParams]);

  useEffect(() => {
    if (!checkoutId) return;
    let active = true;
    const load = async () => {
      try {
        const s = await api.get<CheckoutStatus>(`/payments/checkout/${checkoutId}`);
        if (!active) return;
        setCheckout(s);
        if (s.status !== "PENDING") {
          sessionStorage.removeItem("pendingCheckoutId");
          await reload();
          if (s.status === "COMPLETED") notify("تم تأكيد الدفع وإصدار الفاتورة.");
        }
      } catch (caught) {
        if (active) setError(errorMessage(caught, "تعذر تحميل حالة الدفع"));
      }
    };
    void load();
    const t = setInterval(() => { if (checkout?.status !== "COMPLETED" && checkout?.status !== "FAILED" && checkout?.status !== "EXPIRED") void load(); }, 4000);
    return () => { active = false; clearInterval(t); };
  }, [checkoutId]);

  async function openDetail(row: ApiRow) {
    try {
      setDetail(await api.get<ApiRow>(`/invoices/${row.id}`));
    } catch (caught) {
      setError(errorMessage(caught, "تعذر تحميل تفاصيل الفاتورة"));
    }
  }

  return (
    <>
      {checkout ? (
        <PortalPanel title="حالة الدفع بالبطاقة" note={`جلسة ${checkout.id}`}>
          <div className="note">الحالة: {checkout.status}</div>
          {checkout.failureReason ? <div className="auth-error" role="alert">{checkout.failureReason}</div> : null}
          {checkout.status === "PENDING" && checkout.url ? <a className="primary" href={checkout.url}>فتح صفحة Stripe</a> : null}
          {checkout.status === "PENDING" ? <div className="note">يتم تحديث الحالة تلقائيًا.</div> : null}
        </PortalPanel>
      ) : null}
      <PortalPanel title="فواتيري" note="فواتير الشراء المدفوعة بالبطاقة. اضغط على الفاتورة لعرض بنودها.">
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الفواتير...</div> : (
          <PortalTableRows
            rows={rows}
            columns={["number", "status", "amountCents", "currency", "issuedAt", "paidAt"]}
            actions={(row) => <button className="link" onClick={() => void openDetail(row)}>تفاصيل</button>}
          />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل الفاتورة" record={detail} onClose={() => setDetail(null)} />
    </>
  );
}

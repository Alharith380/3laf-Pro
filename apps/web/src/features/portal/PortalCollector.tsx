"use client";

import { useState } from "react";
import { api } from "../../lib/api";
import { DetailDialog, errorMessage, PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";
import PortalGuarantees from "./PortalGuarantees";

export default function PortalCollector({ role, notify }: { role: string | undefined; notify: (message: string) => void }) {
  const farmers = usePortalList<ApiRow>("/farmers");
  const aggregated = usePortalList<ApiRow>("/farmers/aggregated-orders");
  const [account, setAccount] = useState<ApiRow | null>(null);

  async function openAccount(row: ApiRow) {
    try { setAccount(await api.get<ApiRow>(`/farmers/${row.id}/account`)); }
    catch (caught) { farmers.setError(errorMessage(caught, "تعذر تحميل حساب الفلاح")); }
  }

  return (
    <>
      <PortalGuarantees role={role} notify={notify} />
      <PortalPanel title="فلاحو الحالب" note="الأرصدة السالبة تظهر كما هي دون تحديد بالصفر.">
        {farmers.error ? <div className="auth-error" role="alert">{farmers.error}</div> : farmers.loading ? <div className="async-state">جارٍ التحميل...</div> : (
          <PortalTableRows rows={farmers.rows} columns={["farmerName", "phone", "collectorId", "balanceCents", "balanceNegative"]}
            actions={(row) => <button className="link" onClick={() => void openAccount(row)}>الحساب</button>} />
        )}
      </PortalPanel>
      <PortalPanel title="طلبات الأعلاف المجمّعة" note="تُجمَّع الطلبات حتى اكتمال حمولة الشاحنة (25 طناً).">
        {aggregated.error ? <div className="auth-error" role="alert">{aggregated.error}</div> : aggregated.loading ? <div className="async-state">جارٍ التحميل...</div> : (
          <PortalTableRows rows={aggregated.rows} columns={["key", "totalKg", "truckCapacityKg", "truckFull", "shortfallKg"]} />
        )}
      </PortalPanel>
      <DetailDialog title="حساب الفلاح" record={account} onClose={() => setAccount(null)} />
    </>
  );
}

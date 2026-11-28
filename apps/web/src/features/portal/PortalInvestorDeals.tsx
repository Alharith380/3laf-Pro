"use client";

import { PortalPanel, PortalTableRows, usePortalList } from "./portal-ui";

/** Every deal entered by this investor's capital, with the snapshot taken at approval. */
export default function PortalInvestorDeals() {
  const deals = usePortalList("/investors/me/deals");

  return (
    <PortalPanel
      title="صفقات أموالي"
      note="تُنشأ المشاركة عند اعتماد الصفقة؛ الحصة والربح محسوبان بنسبة رأس مالك من الصندوق وقتها. الصفقات الملغية لا تُحتسب في الأرباح."
    >
      {deals.error ? <div className="auth-error" role="alert">{deals.error}</div>
        : deals.loading ? <div className="async-state">جارٍ تحميل الصفقات...</div>
          : (
            <PortalTableRows
              rows={deals.rows}
              columns={["dealId", "monthKey", "shareBps", "profitBaseCents", "profitCents", "status", "dealStatus"]}
            />
          )}
    </PortalPanel>
  );
}

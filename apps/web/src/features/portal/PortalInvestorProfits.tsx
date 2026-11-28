"use client";

import { PortalPanel, PortalTableRows, usePortalList } from "./portal-ui";

/** Monthly profit payouts for the signed-in investor. */
export default function PortalInvestorProfits() {
  const profits = usePortalList("/investors/me/profits");

  return (
    <PortalPanel
      title="أرباحي الشهرية"
      note="تُحسب المستحقات شهرياً ثم تعتمدها الإدارة المالية وتُقيّد في الدفتر قبل ظهورها مدفوعة."
    >
      {profits.error ? <div className="auth-error" role="alert">{profits.error}</div>
        : profits.loading ? <div className="async-state">جارٍ تحميل الأرباح...</div>
          : (
            <PortalTableRows
              rows={profits.rows}
              columns={["monthKey", "amountCents", "status", "runStatus", "paidAt"]}
            />
          )}
    </PortalPanel>
  );
}

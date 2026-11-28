"use client";

import { formatMoneyCents } from "../../shared/lib/format";
import { StateBadge } from "../../shared/ui";
import { PortalPanel, fieldValue, usePortalList, type ApiRow } from "./portal-ui";

/** Investor's own profile — resolved by the backend from the token, never from an id in the URL. */
export default function PortalInvestor() {
  const profile = usePortalList<ApiRow>("/investors/me");
  const me = profile.rows[0];

  return (
    <PortalPanel
      title="استثماري"
      note="بياناتك الشخصية ورأس مالك. تُضاف الأموال إلى الصندوق بعد تأكيد مدير المكتب وتقييد المالية."
    >
      {profile.error ? <div className="auth-error" role="alert">{profile.error}</div>
        : profile.loading ? <div className="async-state">جارٍ تحميل ملفك الاستثماري...</div>
          : !me ? <div className="empty">لا يوجد ملف استثماري لهذا الحساب</div>
            : (
              <div className="table-wrap"><table><tbody>
                <tr><td><b>الاسم</b></td><td>{fieldValue("fullName", me.fullName)}</td></tr>
                <tr><td><b>الهاتف</b></td><td dir="ltr">{fieldValue("phone", me.phone)}</td></tr>
                <tr><td><b>رقم الهوية</b></td><td dir="ltr">{fieldValue("nationalId", me.nationalId)}</td></tr>
                <tr><td><b>الآيبان</b></td><td dir="ltr">{fieldValue("iban", me.iban)}</td></tr>
                <tr><td><b>العنوان</b></td><td>{fieldValue("address", me.address)}</td></tr>
                <tr><td><b>رأس المال</b></td><td>{typeof me.capitalAmountCents === "number" ? formatMoneyCents(me.capitalAmountCents) : "—"}</td></tr>
                <tr><td><b>حالة رأس المال</b></td><td><StateBadge value={me.capitalStatus} /></td></tr>
                <tr><td><b>إجمالي الصندوق</b></td><td>{typeof me.totalPoolCents === "number" ? formatMoneyCents(me.totalPoolCents) : "—"}</td></tr>
                <tr><td><b>حصتي من الصندوق</b></td><td>
                  {typeof me.capitalAmountCents === "number" && typeof me.totalPoolCents === "number" && me.totalPoolCents > 0
                    ? `${((me.capitalAmountCents / me.totalPoolCents) * 100).toFixed(2)}%`
                    : "—"}
                </td></tr>
                <tr><td><b>صفقات شاركت فيها</b></td><td>{fieldValue("investedDealsCount", me.investedDealsCount)}</td></tr>
                <tr><td><b>أرباح مدفوعة</b></td><td>{typeof me.paidProfitCents === "number" ? formatMoneyCents(me.paidProfitCents) : "—"}</td></tr>
                <tr><td><b>أرباح مستحقة</b></td><td>{typeof me.pendingProfitCents === "number" ? formatMoneyCents(me.pendingProfitCents) : "—"}</td></tr>
              </tbody></table></div>
            )}
    </PortalPanel>
  );
}

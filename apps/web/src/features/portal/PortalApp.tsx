"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "../../lib/api";
import type { LoginUser } from "../../lib/auth";
import { landingRoute } from "../auth/session";
import { cacheUser, cachedUser } from "../../shared/lib/session";
import { Toast } from "../../shared/ui";
import { PORTAL_PAGES, PortalShell, portalCanOpen, portalPageKeyForPath, type PortalPageKey } from "../../shared/shell";
import { PortalDashboard } from "./PortalDashboard";
import { PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";
import PortalNotifications from "./PortalNotifications";
import PortalStatement from "./PortalStatement";
import PortalShipments from "./PortalShipments";
import PortalMarket from "./PortalMarket";
import PortalDeals from "./PortalDeals";
import PortalDeliveries from "./PortalDeliveries";
import PortalDisputes from "./PortalDisputes";
import PortalGuarantees from "./PortalGuarantees";
import PortalConsignments from "./PortalConsignments";
import PortalFarmerAccount from "./PortalFarmerAccount";
import PortalCollector from "./PortalCollector";
import PortalInvestor from "./PortalInvestor";
import PortalInvestorDeals from "./PortalInvestorDeals";
import PortalInvestorProfits from "./PortalInvestorProfits";
import PortalInvoices from "./PortalInvoices";

function PortalPrices() {
  const { rows, loading, error } = usePortalList<ApiRow>("/prices");
  const columns = rows[0] ? Object.keys(rows[0]).slice(0, 7) : [];
  return (
    <PortalPanel title="الأسعار المعتمدة" note="الأسعار موحّدة ومعتمدة للمنصة؛ القراءة فقط من البوابة.">
      {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الأسعار...</div> : (
        <PortalTableRows rows={rows} columns={columns} />
      )}
    </PortalPanel>
  );
}

/** Portal area: shell/navigation from shared config; each page owns its list and mutations. */
export function PortalApp() {
  const pathname = usePathname();
  const router = useRouter();
  // Start null on both server and client; the cached profile is applied in an effect
  // so a hard refresh cannot produce a hydration mismatch in the role-based nav.
  const [user, setUser] = useState<LoginUser | null>(null);
  const [toast, setToast] = useState("");
  const key = portalPageKeyForPath(pathname ?? undefined);
  const notify = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    if (!window.localStorage.getItem("auth_token")) {
      router.replace("/login");
      return;
    }
    setUser(cachedUser());
    api.get<LoginUser>("/auth/me").then((profile) => {
      cacheUser(profile);
      setUser(profile);
      const target = landingRoute(profile);
      if (profile.status !== "ACTIVE" || target !== "/portal") router.replace(target);
    }).catch(() => router.replace("/login"));
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (user && !portalCanOpen(user.role, key)) {
    return (
      <PortalShell user={user}>
        <section className="panel"><div className="auth-error">هذه الصفحة غير متاحة لدورك.</div></section>
      </PortalShell>
    );
  }

  return (
    <PortalShell user={user}>
      <Toast message={toast} />
      {key === "home" ? (
        <PortalDashboard
          role={user?.role}
          userName={user?.fullName}
          onNavigate={(page: PortalPageKey) => router.push(PORTAL_PAGES[page].href)}
        />
      ) : key === "shipments" ? <PortalShipments role={user?.role} notify={notify} />
        : key === "prices" ? <PortalPrices />
        : key === "market" ? <PortalMarket role={user?.role} notify={notify} />
        : key === "deals" ? <PortalDeals role={user?.role} notify={notify} />
        : key === "deliveries" ? <PortalDeliveries role={user?.role} notify={notify} />
        : key === "statement" ? <PortalStatement user={user} notify={notify} />
        : key === "disputes" ? <PortalDisputes role={user?.role} notify={notify} />
        : key === "consignments" ? <PortalConsignments role={user?.role} notify={notify} />
        : key === "guarantees" ? <PortalGuarantees role={user?.role} notify={notify} />
        : key === "farmer" ? <PortalFarmerAccount role={user?.role} notify={notify} />
        : key === "collector" ? <PortalCollector role={user?.role} notify={notify} />
        : key === "investor" ? <PortalInvestor />
        : key === "investor-deals" ? <PortalInvestorDeals />
        : key === "investor-profits" ? <PortalInvestorProfits />
        : key === "invoices" ? <PortalInvoices notify={notify} />
        : key === "notifications" ? <PortalNotifications notify={notify} />
        : <section className="panel"><div className="empty">لا توجد بيانات متاحة</div></section>}
    </PortalShell>
  );
}

"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "../../lib/api";
import type { LoginUser } from "../../lib/auth";
import { landingRoute } from "../auth/session";
import { cacheUser } from "../../shared/lib/session";
import { AdminShell, ADMIN_PAGES, adminCanOpen, adminPageKeyForPath, type AdminPageKey } from "../../shared/shell";
import { Toast } from "../../shared/ui";
import { Dashboard } from "../dashboard";
import { MaterialsAdmin } from "../materials";
import { ShipmentsAdmin } from "../shipment";
import { PricesAdmin } from "../prices";
import { CreditAdmin } from "../credit";
import { SettingsAdmin } from "../settings";
import { UsersAdmin } from "../users";
import { DealsAdmin } from "../deals";
import { DeliveryAdmin } from "../delivery";
import { DisputesAdmin } from "../disputes";
import { LedgerAdmin } from "../ledger";
import { PaymentsAdmin } from "../payments";
import { CommissionsAdmin } from "../commissions";
import { SettlementsAdmin } from "../settlements";
import { GuaranteesAdmin } from "../guarantees";
import { FarmersAdmin } from "../farmer";
import { ConsignmentAdmin } from "../consignment";
import { ReportsAdmin } from "../reports";
import { AuditAdmin } from "../audit";
import { InvestorsAdmin, InvestorProfitsAdmin } from "../investors";

/** The admin area is a thin router: each page lives in its own feature module. */
export function AdminApp() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<LoginUser | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!window.localStorage.getItem("auth_token")) {
      router.replace("/login");
      return;
    }
    api.get<LoginUser>("/auth/me").then((profile) => {
      cacheUser(profile);
      setUser(profile);
      const target = landingRoute(profile);
      if (profile.status !== "ACTIVE" || target !== "/admin") router.replace(target);
    }).catch(() => router.replace("/login"));
  }, [router]);

  const pageKey = adminPageKeyForPath(pathname ?? undefined);
  const navigate = (key: AdminPageKey) => {
    router.push(ADMIN_PAGES[key].href);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2200);
  };

  // Hiding a nav item is not enough: a typed URL must be blocked too.
  if (user && !adminCanOpen(user.role, pageKey)) {
    return (
      <AdminShell user={user} onNavigate={navigate}>
        <section className="panel"><div className="auth-error">هذه الصفحة غير متاحة لدورك.</div></section>
      </AdminShell>
    );
  }

  return (
    <>
      <AdminShell
        user={user}
        onNavigate={navigate}
        onSearch={(query) => notify(query ? `البحث عن: ${query}` : "أدخل كلمة للبحث")}
        onHelp={() => notify("سيتم التواصل معك قريبًا")}
      >
        {pageKey === "dashboard" ? <Dashboard navigate={navigate} role={user?.role} userName={user?.fullName} /> :
          pageKey === "materials" ? <MaterialsAdmin notify={notify} /> :
          pageKey === "shipments" ? <ShipmentsAdmin notify={notify} /> :
          pageKey === "prices" ? <PricesAdmin notify={notify} /> :
          pageKey === "credit" ? <CreditAdmin notify={notify} /> :
          pageKey === "settings" ? <SettingsAdmin notify={notify} /> :
          pageKey === "orders" ? <DealsAdmin /> :
          pageKey === "delivery" ? <DeliveryAdmin /> :
          pageKey === "disputes" ? <DisputesAdmin /> :
          pageKey === "ledger" ? <LedgerAdmin /> :
          pageKey === "payments" ? <PaymentsAdmin /> :
          pageKey === "commissions" ? <CommissionsAdmin /> :
          pageKey === "settlements" ? <SettlementsAdmin /> :
          pageKey === "guarantees" ? <GuaranteesAdmin /> :
          pageKey === "farmers" ? <FarmersAdmin /> :
          pageKey === "consignments" ? <ConsignmentAdmin /> :
          pageKey === "reports" ? <ReportsAdmin /> :
          pageKey === "audit" ? <AuditAdmin /> :
          pageKey === "users" ? <UsersAdmin notify={notify} viewerRole={user?.role} /> :
          pageKey === "investors" ? <InvestorsAdmin notify={notify} viewerRole={user?.role} /> :
          <InvestorProfitsAdmin notify={notify} viewerRole={user?.role} />}
      </AdminShell>
      <Toast message={toast} />
    </>
  );
}

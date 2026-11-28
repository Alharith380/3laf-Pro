"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { BRAND_NAME } from "../lib/brand";
import { AppShell, type ShellUser } from "./AppShell";
import { PORTAL_PAGES, portalNavForRole, portalPageKeyForPath, type PortalPageKey } from "./navigation";

export function PortalShell({
  user,
  children,
  onNavigate,
  footer,
  heading,
  breadcrumbTitle,
}: {
  user: ShellUser;
  children: ReactNode;
  onNavigate?: (key: PortalPageKey) => void;
  footer?: ReactNode;
  heading?: { title: string; subtitle?: string };
  breadcrumbTitle?: string;
}) {
  const pathname = usePathname();
  const activeKey = portalPageKeyForPath(pathname ?? undefined);
  const items = portalNavForRole(user?.role);
  const page = PORTAL_PAGES[activeKey];
  return (
    <AppShell
      items={items}
      activeKey={activeKey}
      user={user}
      brandSubtitle="بوابة الحساب والعمليات"
      spaceLabel="بوابة الأطراف"
      breadcrumbRoot="البوابة"
      breadcrumbTitle={breadcrumbTitle ?? page.title}
      heading={heading ?? { title: page.title, subtitle: page.subtitle }}
      notificationsHref="/portal/notifications"
      footer={footer ?? <><span>عملياتك مباشرة على المنصة · أسماء الأطراف للإدارة فقط</span><span>{BRAND_NAME} © 2026</span></>}
      onNavigate={onNavigate ? (item) => onNavigate(item.key) : undefined}
    >
      {children}
    </AppShell>
  );
}

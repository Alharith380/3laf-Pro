"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { BRAND_NAME } from "../lib/brand";
import { AppShell, type ShellUser } from "./AppShell";
import { adminNavForRole, adminPageKeyForPath, type AdminPageKey } from "./navigation";

export function AdminShell({
  user,
  children,
  footer,
  heading,
  breadcrumbTitle,
  onNavigate,
  onSearch,
  onHelp,
}: {
  user: ShellUser;
  children: ReactNode;
  footer?: ReactNode;
  heading?: { title: string; subtitle?: string };
  breadcrumbTitle?: string;
  onNavigate?: (key: AdminPageKey) => void;
  onSearch?: (query: string) => void;
  onHelp?: () => void;
}) {
  const pathname = usePathname();
  const activeKey = adminPageKeyForPath(pathname ?? undefined);
  return (
    <AppShell
      items={adminNavForRole(user?.role)}
      activeKey={activeKey}
      user={user}
      brandSubtitle="حلقة وصل، وتجارة أوثق"
      spaceLabel="مساحة الإدارة"
      breadcrumbRoot="الرئيسية"
      breadcrumbTitle={breadcrumbTitle}
      heading={heading}
      searchPlaceholder="ابحث عن شحنة، طلب، أو حركة مالية..."
      onSearch={onSearch}
      onHelp={onHelp}
      showHelp
      footer={footer ?? (
        <>
          <span>كل العمليات تتم عبر الإدارة · العملة USD</span>
          <span>{BRAND_NAME} © 2026 · بيانات توضيحية</span>
        </>
      )}
      onNavigate={onNavigate ? (item) => onNavigate(item.key) : undefined}
    >
      {children}
    </AppShell>
  );
}

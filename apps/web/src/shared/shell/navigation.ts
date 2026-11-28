import type { IconName } from "../ui/Icon";

/** One nav record drives labels, routes, icons and breadcrumbs everywhere. */
export type NavMeta<K extends string = string> = {
  key: K;
  title: string;
  subtitle: string;
  href: string;
  icon: IconName;
  roles?: readonly string[];
};

export type AdminPageKey =
  | "dashboard"
  | "materials"
  | "shipments"
  | "prices"
  | "credit"
  | "settings"
  | "orders"
  | "disputes"
  | "payments"
  | "commissions"
  | "audit"
  | "consignments"
  | "delivery"
  | "ledger"
  | "settlements"
  | "guarantees"
  | "farmers"
  | "reports"
  | "users"
  | "investors"
  | "investor-profits";

export const ADMIN_NAV: NavMeta<AdminPageKey>[] = [
  { key: "dashboard", title: "لوحة التحكم", subtitle: "نظرة شاملة على عمليات المنصة وأدائها اليومي.", href: "/", icon: "dashboard" },
  { key: "materials", title: "المواد والدرجات", subtitle: "إدارة أصناف الأعلاف والحبوب ودرجاتها المعتمدة.", href: "/admin/materials", icon: "price" },
  { key: "credit", title: "ائتمان المجارش", subtitle: "متابعة السقوف والاستخدام وحالة التعرض الائتماني.", href: "/admin/credit", icon: "credit" },
  { key: "settings", title: "إعدادات السياسات", subtitle: "إدارة القيم المعتمدة والتواريخ النافذة للمنصة.", href: "/admin/settings", icon: "settings" },
  { key: "shipments", title: "إدارة الشحنات", subtitle: "راجع الشحنات الجديدة واعتمد الجاهز منها للإدراج.", href: "/admin/shipments", icon: "box" },
  { key: "disputes", title: "النزاعات", subtitle: "مراجعة النزاعات والأدلة والمبالغ المحجوزة واتخاذ القرار.", href: "/admin/disputes", icon: "alert" },
  { key: "payments", title: "الدفعات والمدفوعات", subtitle: "تسجيل الدفعات اليدوية ومتابعة نتائج الدفع والحساب المعلّق.", href: "/admin/payments", icon: "wallet" },
  { key: "commissions", title: "العمولات والنسب", subtitle: "مراجعة العمولات المحسوبة وتحديث النسب المعتمدة دون المساس بالصفقات القائمة.", href: "/admin/commissions", icon: "price" },
  { key: "consignments", title: "البيع بالأمانة", subtitle: "استلام المحصول وعرضه للبيع وتسوية صافي المستحق للفلاح.", href: "/admin/consignments", icon: "order" },
  { key: "audit", title: "سجل التدقيق", subtitle: "عرض العمليات المسجلة قبل وبعد كل تغيير للقراءة فقط.", href: "/admin/audit-logs", icon: "report" },
  { key: "prices", title: "الأسعار اليومية", subtitle: "أسعار موحّدة ومعتمدة لجميع عمليات التداول.", href: "/admin/prices", icon: "price" },
  { key: "orders", title: "الطلبات والبيع", subtitle: "متابعة الحجوزات واعتماد عمليات البيع عبر الإدارة.", href: "/admin/deals", icon: "order" },
  { key: "delivery", title: "التسليم والاستلام", subtitle: "تتبّع الشحنات من الانطلاق حتى تأكيد الاستلام.", href: "/admin/deliveries", icon: "truck" },
  { key: "ledger", title: "دفتر الأستاذ المالي", subtitle: "سجل موحّد للحركات والأرصدة المدينة والدائنة.", href: "/admin/ledger", icon: "wallet" },
  { key: "settlements", title: "التسويات والعمولات", subtitle: "راجع المستحقات وأغلق التسويات المالية.", href: "/admin/settlements", icon: "price" },
  { key: "guarantees", title: "إدارة الكفالات", subtitle: "إدارة كفالات الحلاب والحدود الائتمانية للمجارش.", href: "/admin/guarantees", icon: "shield" },
  { key: "farmers", title: "الفلاحون", subtitle: "ربط الفلاحين بالحالبين ومتابعة الأرصدة وتجميع طلبات الأعلاف.", href: "/admin/farmers", icon: "users" },
  { key: "reports", title: "التقارير", subtitle: "حوّل حركة البضائع والعمليات المالية إلى رؤى واضحة.", href: "/admin/reports", icon: "report" },
  { key: "users", title: "المستخدمون والأدوار", subtitle: "إدارة الحسابات والصلاحيات والوصول إلى المنصة.", href: "/admin/users", icon: "users" },
  { key: "investors", title: "المستثمرون", subtitle: "مراجعة طلبات المستثمرين وتأكيد استلام رأس المال وإضافته.",
    href: "/admin/investors", icon: "users", roles: ["OWNER", "OFFICE_MANAGER", "FINANCE_MANAGER"] },
  { key: "investor-profits", title: "أرباح المستثمرين", subtitle: "حساب المستحقات الشهرية واعتماد صرف أرباح المستثمرين.",
    href: "/admin/investor-profits", icon: "wallet", roles: ["OWNER", "FINANCE_MANAGER"] },
];

export const ADMIN_PAGES = Object.fromEntries(ADMIN_NAV.map((item) => [item.key, item])) as Record<AdminPageKey, NavMeta<AdminPageKey>>;

/** Roles declared on a nav record restrict both the sidebar and deep links. */
export function adminNavForRole(role?: string): NavMeta<AdminPageKey>[] {
  if (!role) return ADMIN_NAV;
  return ADMIN_NAV.filter((item) => !item.roles || item.roles.includes(role));
}

export function adminCanOpen(role: string | undefined, key: AdminPageKey): boolean {
  if (!role) return true;
  const nav = ADMIN_PAGES[key];
  return !nav?.roles || nav.roles.includes(role);
}

const ADMIN_PATHS: Record<string, AdminPageKey> = {
  ...Object.fromEntries(ADMIN_NAV.map((item) => [item.href, item.key] as const)),
  "/materials": "materials",
  "/shipments": "shipments",
  "/prices": "prices",
  "/credit": "credit",
  "/settings": "settings",
  "/consignments": "consignments",
  "/audit-logs": "audit",
  "/deals": "orders",
  "/disputes": "disputes",
  "/payments": "payments",
  "/commissions": "commissions",
  "/deliveries": "delivery",
  "/ledger": "ledger",
  "/settlements": "settlements",
  "/guarantees": "guarantees",
  "/farmers": "farmers",
  "/reports": "reports",
  "/users": "users",
  "/admin/consignment": "consignments",
  "/admin/consignments-new": "consignments",
};

export function adminPageKeyForPath(pathname?: string): AdminPageKey {
  return ADMIN_PATHS[pathname ?? "/"] ?? "dashboard";
}

export type PortalPageKey =
  | "home"
  | "prices"
  | "shipments"
  | "market"
  | "deals"
  | "deliveries"
  | "statement"
  | "disputes"
  | "consignments"
  | "guarantees"
  | "farmer"
  | "collector"
  | "investor"
  | "investor-deals"
  | "investor-profits"
  | "invoices"
  | "notifications";

export const PORTAL_NAV: NavMeta<PortalPageKey>[] = [
  { key: "home", title: "بوابة الحساب", subtitle: "ملخص حسابك وحالاتك التشغيلية", href: "/portal", icon: "dashboard" },
  { key: "prices", title: "الأسعار المعتمدة", subtitle: "أسعار القراءة فقط", href: "/portal/prices", icon: "price" },
  { key: "shipments", title: "شحناتي", subtitle: "حالات الشحنات ومراحلها", href: "/portal/shipments", icon: "box" },
  { key: "market", title: "السوق", subtitle: "الشحنات المعروضة والجاهزة للحجز", href: "/portal/market", icon: "order" },
  { key: "deals", title: "صفقاتي", subtitle: "الأسعار المثبتة وحالات الصفقات", href: "/portal/deals", icon: "order" },
  { key: "deliveries", title: "التسليم والاستلام", subtitle: "قراءة أوزان التسليم والموعد التلقائي", href: "/portal/deliveries", icon: "truck" },
  { key: "statement", title: "كشف الحساب", subtitle: "الكمية والسعر والعمولة والصافي والدفعات", href: "/portal/statement", icon: "wallet" },
  { key: "disputes", title: "النزاعات", subtitle: "قراءة حالة النزاع والأدلة والمبلغ المحجوز", href: "/portal/disputes", icon: "alert" },
  { key: "consignments", title: "الأمانة", subtitle: "حالة المحصول والصافي حسب رده الباك", href: "/portal/consignments", icon: "order" },
  { key: "guarantees", title: "الكفالات", subtitle: "العقود والسقوف والفلاحون المرتبطون", href: "/portal/guarantees", icon: "shield" },
  { key: "farmer", title: "حساب الفلاح", subtitle: "الدين والكفيل والرصيد", href: "/portal/farmer", icon: "users" },
  { key: "collector", title: "حساب الحالب", subtitle: "الكفالة والفلاحون والتحصيل", href: "/portal/collector", icon: "users" },
  { key: "investor", title: "استثماري", subtitle: "رأس المال والبيانات الشخصية وحصتي من الصندوق", href: "/portal/investor", icon: "wallet" },
  { key: "investor-deals", title: "صفقات أموالي", subtitle: "كل صفقة دخلت أموالها بها ونصيبي من ربحها", href: "/portal/investor-deals", icon: "order" },
  { key: "investor-profits", title: "أرباحي الشهرية", subtitle: "المستحقات والمدفوعات الشهرية", href: "/portal/investor-profits", icon: "price" },
  { key: "invoices", title: "فواتيري", subtitle: "فواتير الشراء المدفوعة بالبطاقة", href: "/portal/invoices", icon: "wallet" },
  { key: "notifications", title: "الإشعارات", subtitle: "أحدث الأحداث الخاصة بحسابك", href: "/portal/notifications", icon: "bell" },
];

export const PORTAL_PAGES = Object.fromEntries(PORTAL_NAV.map((item) => [item.key, item])) as Record<PortalPageKey, NavMeta<PortalPageKey>>;

export const PORTAL_ROLE_PAGES: Record<string, PortalPageKey[]> = {
  TRADER: ["home", "prices", "shipments", "market", "deals", "deliveries", "statement", "disputes", "notifications"],
  CRUSHER: ["home", "prices", "market", "deals", "deliveries", "statement", "disputes", "invoices", "notifications"],
  FARMER: ["home", "prices", "market", "deals", "consignments", "farmer", "deliveries", "statement", "disputes", "invoices", "notifications"],
  MILK_COLLECTOR: ["home", "guarantees", "collector", "statement", "notifications"],
  INVESTOR: ["home", "investor", "investor-deals", "investor-profits", "notifications"],
};

const PORTAL_PATHS: Record<string, PortalPageKey> = Object.fromEntries(PORTAL_NAV.map((item) => [item.href, item.key] as const));

export function portalPageKeyForPath(pathname?: string): PortalPageKey {
  const clean = (pathname ?? "/portal").replace(/\/$/, "") || "/portal";
  return PORTAL_PATHS[clean] ?? "home";
}

/** Only the pages the current role may see, in config order. */
export function portalNavForRole(role?: string): NavMeta<PortalPageKey>[] {
  const keys = PORTAL_ROLE_PAGES[role ?? ""] ?? ["home"];
  return keys.map((key) => PORTAL_PAGES[key]);
}

/** Deep-link guard: nav hiding alone must not grant access to a hidden page. */
export function portalCanOpen(role: string | undefined, key: PortalPageKey): boolean {
  if (!role) return true; // wait for /auth/me before deciding
  return (PORTAL_ROLE_PAGES[role] ?? ["home"]).includes(key);
}

export function portalEndpoint(key: PortalPageKey, userId?: string): string | undefined {
  const endpoints: Partial<Record<PortalPageKey, string>> = {
    prices: "/prices",
    shipments: "/shipments",
    market: "/market",
    deals: "/deals",
    deliveries: "/delivery",
    statement: userId ? `/ledger/statement?partyId=${userId}` : undefined,
    disputes: "/disputes",
    consignments: "/consignments",
    guarantees: "/guarantees",
    farmer: "/farmers/me/account",
    collector: "/guarantees",
    investor: "/investors/me",
    "investor-deals": "/investors/me/deals",
    "investor-profits": "/investors/me/profits",
    invoices: "/invoices",
    notifications: "/notifications",
  };
  return endpoints[key];
}

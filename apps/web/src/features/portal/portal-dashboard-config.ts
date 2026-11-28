import { PORTAL_PAGES, type PortalPageKey } from "../../shared/shell/navigation";
import type { IconName } from "../../shared/ui/Icon";

export type PortalQuickAction = { label: string; page: PortalPageKey; icon: IconName };
export type PortalStat = { label: string; value: string; hint: string; page: PortalPageKey; icon: IconName };
export type PortalDashboardVariant = {
  badge: string;
  title: string;
  note: string;
  stats: PortalStat[];
  quick: PortalQuickAction[];
  spotlight: { title: string; lines: string[]; page: PortalPageKey };
};

/** A distinct dashboard for every field role; summary figures are illustrative like the admin dashboards. */
export const PORTAL_DASHBOARDS: Record<string, PortalDashboardVariant> = {
  TRADER: {
    badge: "تاجر",
    title: "لوحة التاجر",
    note: "تابع شحناتك وصفقاتك وأسعار اليوم المعتمدة من مكان واحد.",
    stats: [
      { label: "شحناتي", value: "4", hint: "2 بانتظار الإدراج", page: "shipments", icon: "box" },
      { label: "صفقات نشطة", value: "2", hint: "أسعار مثبّتة", page: "deals", icon: "order" },
      { label: "تسليمات قادمة", value: "1", hint: "خلال 48 ساعة", page: "deliveries", icon: "truck" },
      { label: "رصيدي", value: "84,250 $", hint: "بعد العمولات", page: "statement", icon: "wallet" },
    ],
    quick: [
      { label: "شحناتي", page: "shipments", icon: "box" },
      { label: "صفقاتي", page: "deals", icon: "order" },
      { label: "كشف الحساب", page: "statement", icon: "wallet" },
    ],
    spotlight: { title: "آخر تحديث", lines: ["SHP-1046 أُدرجت في السوق", "سعر الشعير FIRST: 315.00 $/طن", "لا توجد نزاعات مفتوحة"], page: "notifications" },
  },
  CRUSHER: {
    badge: "مجرشة",
    title: "لوحة المجرشة",
    note: "السوق المعروض وصفقاتك وائتمانك المتاح في لوحة واحدة.",
    stats: [
      { label: "عروض السوق", value: "6", hint: "جاهزة للحجز", page: "market", icon: "order" },
      { label: "صفقاتي", value: "2", hint: "1 بانتظار الاعتماد", page: "deals", icon: "order" },
      { label: "الائتمان المستخدم", value: "94.5%", hint: "5,500 $ متبقية", page: "statement", icon: "credit" },
      { label: "تسليمات اليوم", value: "1", hint: "ORD-2084", page: "deliveries", icon: "truck" },
    ],
    quick: [
      { label: "السوق", page: "market", icon: "order" },
      { label: "صفقاتي", page: "deals", icon: "order" },
      { label: "كشف الحساب", page: "statement", icon: "wallet" },
    ],
    spotlight: { title: "تنبيه ائتماني", lines: ["السقف: 100,000 $", "المستخدم: 94,500 $", "راجع السقف قبل حجز كمية جديدة"], page: "statement" },
  },
  FARMER: {
    badge: "فلاح",
    title: "لوحة الفلاح",
    note: "محصولك بالأمانة، طلبات الأعلاف، وصافي المستحق بعد الردّ.",
    stats: [
      { label: "محصول بالأمانة", value: "3", hint: "20 طن شعير", page: "consignments", icon: "box" },
      { label: "سوق الأعلاف", value: "—", hint: "شحنات متاحة للحجز", page: "market", icon: "order" },
      { label: "دين الحالب", value: "1,200 $", hint: "يُخصم عند التسوية", page: "farmer", icon: "users" },
      { label: "الصافي المستحق", value: "—", hint: "بعد ردّ الباك", page: "statement", icon: "wallet" },
    ],
    quick: [
      { label: "الأمانة", page: "consignments", icon: "box" },
      { label: "السوق", page: "market", icon: "order" },
      { label: "حسابي", page: "farmer", icon: "users" },
    ],
    spotlight: { title: "حالة المحصول", lines: ["CON-1001: تم البيع", "الوزن: 20,000 كغ", "الرصيد: -450.00 $ حتى ردّ الباك"], page: "consignments" },
  },
  MILK_COLLECTOR: {
    badge: "حالب",
    title: "لوحة الحالب",
    note: "الكفالة والفلاحون المرتبطون والتحصيلات في مكان واحد.",
    stats: [
      { label: "فلاحون مرتبطون", value: "5", hint: "حسابات نشطة", page: "collector", icon: "users" },
      { label: "سقف الكفالة", value: "50,000 $", hint: "48,800 $ متاح", page: "guarantees", icon: "shield" },
      { label: "تحصيلات اليوم", value: "3", hint: "عملية محصّلة", page: "statement", icon: "wallet" },
      { label: "إشعارات جديدة", value: "1", hint: "تحديث كفالة", page: "notifications", icon: "bell" },
    ],
    quick: [
      { label: "الكفالات", page: "guarantees", icon: "shield" },
      { label: "حساب الحالب", page: "collector", icon: "users" },
      { label: "كشف الحساب", page: "statement", icon: "wallet" },
    ],
    spotlight: { title: "آخر تحديث", lines: ["GUA-1001 نشطة", "سقف الحالب: 50,000 $", "لا توجد كفالات منتهية"], page: "guarantees" },
  },
  INVESTOR: {
    badge: "مستثمر",
    title: "لوحة المستثمر",
    note: "تابع رأس مالك، وكل صفقة دخلت أموالك بها، وأرباحك الشهرية من مكان واحد.",
    stats: [
      { label: "رأس المال", value: "—", hint: "يظهر بعد قيد المالية", page: "investor", icon: "wallet" },
      { label: "صفقات موّلة", value: "—", hint: "القائمة أدناه محدّثة من الباك", page: "investor-deals", icon: "order" },
      { label: "أرباح مستحقة", value: "—", hint: "تُحسب شهرياً", page: "investor-profits", icon: "price" },
      { label: "آخر دفعة", value: "—", hint: "بعد اعتماد المالية", page: "investor-profits", icon: "report" },
    ],
    quick: [
      { label: "استثماري", page: "investor", icon: "wallet" },
      { label: "صفقات أموالي", page: "investor-deals", icon: "order" },
      { label: "أرباحي الشهرية", page: "investor-profits", icon: "price" },
    ],
    spotlight: { title: "كيف تعمل الاستثمارات", lines: [
      "مدير المكتب يؤكد استلام المبلغ ثم المالية تُقيّده",
      "تُنشأ حصتك من كل صفقة عند اعتمادها",
      "تُحسب الأرباح شهرياً وتُصرف بعد اعتماد المالية",
    ], page: "investor-deals" },
  },
};

/** Used by the dashboard header and navigation labels in one place. */
export const portalPageTitle = (page: PortalPageKey) => PORTAL_PAGES[page].title;

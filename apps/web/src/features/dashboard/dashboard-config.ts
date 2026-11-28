import { BRAND_NAME } from "../../shared/lib/brand";
import { PAGES as pages } from "../../shared/shell/admin-page-details";
import type { AdminPageKey } from "../../shared/shell/navigation";
import type { AdminRole } from "../../shared/lib/permissions";

export type AdminStat = { label: string; value: string; target: AdminPageKey; hint: string };
export type AdminFollowUp = { label: string; detail: string; target: AdminPageKey };
export type AdminDashboardVariant = {
  title: string;
  note: string;
  cta: { label: string; target: AdminPageKey };
  stats: AdminStat[];
  followUps: AdminFollowUp[];
  latest: { title: string; target: AdminPageKey; rows?: string[][] };
  story: { eyebrow: string; title: string; subtitle: string };
};

/** Each admin role gets its own dashboard: operations, office work, or finance. */
export const DASHBOARDS: Record<AdminRole, AdminDashboardVariant> = {
  OWNER: {
    title: "صباح الخير",
    note: "حركة السوق نشطة، راجع طلبات اليوم والشحنات المعلقة.",
    cta: { label: "مراجعة الشحنات", target: "shipments" },
    stats: [
      { label: "شحنات معلّقة", value: "12", target: "shipments", hint: "تحتاج اعتماد الإدارة" },
      { label: "طلبات نشطة", value: "28", target: "orders", hint: "↑ تحسن عن الأسبوع السابق" },
      { label: "السيولة المتاحة", value: "84,250 $", target: "ledger", hint: "الرصيد المتاح للتسوية" },
      { label: "عمولات الشهر", value: "3,180 $", target: "settlements", hint: "↑ 9% عن الشهر الماضي" },
    ],
    followUps: [
      { label: "12 شحنة بانتظار المراجعة", detail: "عرض التفاصيل والاعتماد", target: "shipments" },
      { label: "5 تسويات مستحقة اليوم", detail: "مطابقة الحركات المالية", target: "settlements" },
      { label: "8 شحنات على الطريق", detail: "تتبّع التسليم", target: "delivery" },
    ],
    latest: { title: "أحدث الشحنات", target: "shipments", rows: pages.shipments.rows },
    story: {
      eyebrow: `عن ${BRAND_NAME}`,
      title: "تجارة أوثق، وقرارات أدق",
      subtitle: "نجمع الأسعار المعتمدة والشحنات والتسويات في لوحة واحدة، مع أثر مالي موثّق لكل عملية.",
    },
  },
  OFFICE_MANAGER: {
    title: "مساحة إدارة المكتب",
    note: "اعتمد الحسابات والشحنات الجديدة، وتابع العمليات اليومية أولاً بأول.",
    cta: { label: "اعتماد الشحنات", target: "shipments" },
    stats: [
      { label: "شحنات بانتظار المراجعة", value: "12", target: "shipments", hint: "تحقق من الصنف والكمية" },
      { label: "طلبات انضمام جديدة", value: "4", target: "users", hint: "بانتظار موافقة المكتب" },
      { label: "بيع بانتظار الاعتماد", value: "8", target: "orders", hint: "الأسعار مثبّتة" },
      { label: "تسليمات اليوم", value: "6", target: "delivery", hint: "3 منها على الطريق" },
    ],
    followUps: [
      { label: "4 حسابات بانتظار الاعتماد", detail: "مراجعة الهوية والصلاحية", target: "users" },
      { label: "12 شحنة بانتظار المراجعة", detail: "الاعتماد أو الرفض مع السبب", target: "shipments" },
      { label: "نزاع مفتوح واحد", detail: "مراجعة الأدلة والمبلغ المحجوز", target: "disputes" },
    ],
    latest: { title: "أحدث الشحنات", target: "shipments", rows: pages.shipments.rows },
    story: {
      eyebrow: "دور مدير المكتب",
      title: "العمليات اليومية بين يديك",
      subtitle: "من طلب الانضمام إلى إدراج الشحنة، تظهر لك كل خطوة تحتاج قراراً مع أثرها موثّقاً.",
    },
  },
  FINANCE_MANAGER: {
    title: "مساحة الشؤون المالية",
    note: "راجع الدفعات والتسويات والتعرض الائتماني. لا تظهر حسابات المكتب في هذه المساحة.",
    cta: { label: "مراجعة الدفعات", target: "payments" },
    stats: [
      { label: "دفعات لتسجيلها", value: "3", target: "payments", hint: "نتائج تحويلات يدوية" },
      { label: "تسويات مستحقة", value: "18,450 $", target: "settlements", hint: "خلال 48 ساعة" },
      { label: "التعرض الائتماني", value: "94,500 $", target: "credit", hint: "من سقف 100,000 $" },
      { label: "قيود الأستاذ", value: "1", target: "ledger", hint: "حركة اليوم" },
    ],
    followUps: [
      { label: "3 دفعات بانتظار التسجيل", detail: "مطابقة المرجع والمبلغ", target: "payments" },
      { label: "5 تسويات مستحقة اليوم", detail: "اعتماد الصافي بعد العمولة", target: "settlements" },
      { label: "سقف ائتماني منخفض", detail: "مجرشة البركة — 5,500 $ متبقية", target: "credit" },
    ],
    latest: { title: "أحدث التسويات", target: "settlements", rows: pages.settlements.rows },
    story: {
      eyebrow: "دور المدير المالي",
      title: "كل رقم له سند واضح",
      subtitle: "الدفعات والعمولات والتسويات في لوحة مالية واحدة، بعيداً عن بيانات حسابات المكتب.",
    },
  },
};

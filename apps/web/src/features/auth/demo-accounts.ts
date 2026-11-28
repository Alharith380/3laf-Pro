/** Demo login data — matches the seeded backend accounts. */

export const DEMO_PASSWORD = "Admin#1234";

type DemoAccount = { role: string; phone: string; label: string; description: string };

/** The three admin roles stay distinct; they share one card with a role picker. */
export const ADMIN_DEMO_ACCOUNTS: DemoAccount[] = [
  { role: "OWNER", phone: "+966500000001", label: "مالك", description: "صلاحيات كاملة وإضافة المستخدمين" },
  { role: "OFFICE_MANAGER", phone: "+966500000002", label: "مدير مكتب", description: "العمليات اليومية واعتماد الحسابات" },
  { role: "FINANCE_MANAGER", phone: "+966500000003", label: "مدير مالي", description: "الدفعات والتسويات دون حسابات المكتب" },
];

/** Five field roles, each with its own shortcut: 1 admin card + 5 = 6 cards. */
export const FIELD_DEMO_ACCOUNTS: DemoAccount[] = [
  { role: "TRADER", phone: "+966500000011", label: "تاجر", description: "شحناتي وصفقاتي" },
  { role: "CRUSHER", phone: "+966500000012", label: "مجرشة", description: "السوق والائتمان" },
  { role: "FARMER", phone: "+966500000013", label: "فلاح", description: "الأمانة والكفالة" },
  { role: "MILK_COLLECTOR", phone: "+966500000014", label: "حالب", description: "الكفالات والتحصيل" },
  { role: "INVESTOR", phone: "+966500000015", label: "مستثمر", description: "رأس مالي وصفقات أموالي وأرباحي" },
];

/** Status accounts are intentionally not advertised in the UI; they remain in mock-api for manual tests. */
export const DEMO_CARD_COUNT = 1 + FIELD_DEMO_ACCOUNTS.length;

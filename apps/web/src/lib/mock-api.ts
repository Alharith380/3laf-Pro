import { BRAND_NAME } from "../shared/lib/brand";
import type { LoginUser } from "./auth";

type MockUser = LoginUser & { password: string; phone: string; companyName?: string; rejectionReason?: string | null };

const DEMO_PASSWORD = "Admin#1234";

const users: MockUser[] = [
  { id: "usr-owner", fullName: "مالك المنصة", phone: "+966500000001", password: DEMO_PASSWORD, role: "OWNER", status: "ACTIVE", companyName: BRAND_NAME },
  { id: "usr-office", fullName: "مدير المكتب", phone: "+966500000002", password: DEMO_PASSWORD, role: "OFFICE_MANAGER", status: "ACTIVE", companyName: "إدارة المكتب" },
  { id: "usr-finance", fullName: "المدير المالي", phone: "+966500000003", password: DEMO_PASSWORD, role: "FINANCE_MANAGER", status: "ACTIVE", companyName: "الشؤون المالية" },
  { id: "usr-trader", fullName: "تاجر الشمال", phone: "+966500000011", password: DEMO_PASSWORD, role: "TRADER", status: "ACTIVE", companyName: "مؤسسة الشمال" },
  { id: "usr-crusher", fullName: "مجرشة البركة", phone: "+966500000012", password: DEMO_PASSWORD, role: "CRUSHER", status: "ACTIVE", companyName: "مجرشة البركة" },
  { id: "usr-farmer", fullName: "فلاح الربيع", phone: "+966500000013", password: DEMO_PASSWORD, role: "FARMER", status: "ACTIVE", companyName: "مزرعة الربيع" },
  { id: "usr-collector", fullName: "حالب القامشلي", phone: "+966500000014", password: DEMO_PASSWORD, role: "MILK_COLLECTOR", status: "ACTIVE", companyName: "حالب القامشلي" },
  { id: "usr-pending", fullName: "حساب قيد المراجعة", phone: "+966500000021", password: DEMO_PASSWORD, role: "TRADER", status: "PENDING", companyName: "حساب تجريبي" },
  { id: "usr-frozen", fullName: "حساب مجمّد", phone: "+966500000022", password: DEMO_PASSWORD, role: "CRUSHER", status: "FROZEN", companyName: "حساب تجريبي" },
  { id: "usr-rejected", fullName: "حساب مرفوض", phone: "+966500000023", password: DEMO_PASSWORD, role: "TRADER", status: "REJECTED", companyName: "مؤسسة غير مطابقة", rejectionReason: "بيانات الهوية غير مطابقة لسجل المكتب" },
];

const materials = [
  { id: "mat-barley", name: "شعير", unit: "TON", status: "ACTIVE", grades: [{ id: "grade-first", name: "FIRST", cleanliness: "CLEAN" }, { id: "grade-second", name: "SECOND", cleanliness: "ACCEPTABLE" }] },
  { id: "mat-corn", name: "ذرة صفراء", unit: "TON", status: "ACTIVE", grades: [{ id: "grade-third", name: "THIRD", cleanliness: "NONE" }] },
];

const shipments = [
  { id: "SHP-1048", status: "REGISTERED", traderName: "تاجر الشمال", traderLabel: "تاجر #A13", traderId: "usr-trader", material: { name: "شعير", grade: "FIRST" }, expectedWeightKg: 25000, deliveryZone: "ريف دمشق - دوما", verification: { status: "PENDING", checkedAt: null } },
  { id: "SHP-1047", status: "APPROVED", traderName: "تاجر الشمال", traderLabel: "تاجر #A13", traderId: "usr-trader", material: { name: "شعير", grade: "FIRST" }, expectedWeightKg: 40000, deliveryZone: "حلب - العريمة", verification: { status: "VERIFIED", checkedAt: "2026-11-23T08:20:00.000Z" } },
  { id: "SHP-1046", status: "LISTED", traderName: "تاجر اليرموك", traderLabel: "تاجر #A21", traderId: "usr-trader", material: { name: "ذرة صفراء", grade: "THIRD" }, expectedWeightKg: 18000, deliveryZone: "حماة - السقيلبية", priceCents: 31000, verification: { status: "OVERRIDE", checkedAt: "2026-11-22T12:00:00.000Z" } },
  { id: "SHP-1045", status: "EXPIRED", traderName: "تاجر الشمال", traderLabel: "تاجر #A13", traderId: "usr-trader", material: { name: "شعير", grade: "SECOND" }, expectedWeightKg: 30000, deliveryZone: "حمص - الرستن", verification: { status: "VERIFIED", checkedAt: "2026-11-20T09:00:00.000Z" } },
];

const data: Record<string, unknown[]> = {
  "/users": users.map(({ password, ...user }) => user),
  "/materials": materials,
  "/prices": [
    { materialId: "mat-barley", materialName: "شعير", gradeId: "grade-first", gradeName: "FIRST", grade: "FIRST", priceCents: 31500, validFrom: "2026-11-23T08:00:00.000Z", validTo: null },
    { materialId: "mat-corn", materialName: "ذرة صفراء", gradeId: "grade-third", gradeName: "THIRD", grade: "THIRD", priceCents: 31000, validFrom: "2026-11-23T08:00:00.000Z", validTo: null },
  ],
  "/credit": [
    { crusherId: "usr-crusher", crusherName: "مجرشة البركة", limitCents: 10000000, usedCents: 9450000, remainingCents: 550000, exposureCents: 9450000, exposureCapCents: 100000000, status: "WARNING" },
  ],
  "/settings/policies": [
    { key: "toleranceBps", valueJson: 50, validFrom: "2026-01-01T00:00:00.000Z", validTo: null },
    { key: "shipmentExpiryHours", valueJson: 72, validFrom: "2026-01-01T00:00:00.000Z", validTo: null },
  ],
  "/shipments": shipments,
  "/shipments/expiring": [shipments[1]],
  "/deals": [
    { id: "ORD-2084", status: "PENDING_APPROVAL", crusherName: "مجرشة البركة", lockedPriceCents: 630000, lockedWeightKg: 20000, paymentTerms: "CREDIT" },
    { id: "ORD-2083", status: "APPROVED", crusherName: "مجرشة السلام", lockedPriceCents: 930000, lockedWeightKg: 30000, paymentTerms: "CASH" },
  ],
  "/delivery": [
    { dealId: "ORD-2084", loadedWeightKg: 25200, receivedWeightKg: 25000, differenceKg: -200, toleranceBps: 50, status: "DELIVERED", autoConfirmAt: "2026-11-25T08:00:00.000Z" },
  ],
  "/disputes": [
    { id: "DSP-1001", status: "OPEN", heldAmountCents: 750000, windowClosesAt: "2026-11-24T08:00:00.000Z", evidenceIds: ["media-1"] },
  ],
  "/ledger/entries": [
    { id: "LED-3098", date: "2026-11-23T08:15:00.000Z", debit: "CRUSHER_RECEIVABLE", credit: "TRADER_PAYABLE", amountCents: 735000, reference: "ORD-2084" },
  ],
  "/payments": [
    { id: "PAY-1001", partyId: "usr-crusher", amountCents: 750000, recordStatus: "PENDING", reference: "TRX-99881", method: "TRANSFER" },
  ],
  "/commissions": [
    { id: "COM-1001", type: "brokerage", amountCents: 15000, reference: "ORD-2084", createdAt: "2026-11-23T09:00:00.000Z" },
  ],
  "/settlements": [
    { id: "SET-0418", amountCents: 617400, status: "SCHEDULED", dueDate: "2026-11-24T08:00:00.000Z" },
  ],
  "/guarantees": [
    { id: "GUA-1001", collectorId: "usr-collector", collectorLabel: "حالب #C4", capCents: 5000000, remainingCents: 4880000, status: "ACTIVE" },
  ],
  "/consignments": [
    { id: "CON-1001", status: "SOLD", weightKg: 20000, balanceCents: -45000, balanceNegative: true },
  ],
  "/notifications": [
    { id: "NTF-1001", type: "SHIPMENT_LISTED", title: "تم إدراج الشحنة", message: "رقم الشحنة SHP-1046", isRead: false, createdAt: "2026-11-23T09:00:00.000Z" },
  ],
  "/reports/dashboard": [
    { pendingShipments: 12, openDeals: 7, totalBalancesCents: 185000000, overdueDebtsCents: 4200000, paymentsToRecord: 3, nextSettlementAt: "2026-11-26T08:00:00.000Z" },
  ],
  "/audit-logs": [
    { id: "AUD-1001", createdAt: "2026-11-23T09:10:00.000Z", userId: "usr-office", entityType: "Shipment", before: { status: "REGISTERED" }, after: { status: "APPROVED" } },
  ],
};

function seedKey(path: string) {
  if (path.startsWith("/shipments/")) {
    if (path === "/shipments/expiring") return "/shipments/expiring";
  }
  if (path.startsWith("/deals/") && !path.endsWith("/cancel") && !path.endsWith("/approve")) {
    const id = path.split("/")[2];
    const deal = (data["/deals"] as Record<string, unknown>[]).find((item) => item.id === id);
    if (deal) return deal;
  }
  if (path.startsWith("/delivery/")) {
    const dealId = path.split("/")[2];
    const delivery = (data["/delivery"] as Record<string, unknown>[]).find((item) => item.dealId === dealId);
    if (delivery) return delivery;
  }
  if (path.startsWith("/shipments/")) {
    const id = path.split("/")[2];
    const shipment = (data["/shipments"] as Record<string, unknown>[]).find((item) => item.id === id);
    if (shipment) return shipment;
  }
  if (path.startsWith("/ledger/statement")) return { partyId: "usr-crusher", statements: data["/ledger/entries"] };
  if (path.startsWith("/commissions/rates")) return { brokerageBps: 200, consignmentBps: 700, collectorBps: 100 };
  if (path.startsWith("/reports/dashboard")) return (data["/reports/dashboard"] as Record<string, unknown>[])[0];
  if (path.startsWith("/reports/")) return [
    { name: "شعير", quantityKg: 25000, amountCents: 750000, commissionCents: 15000 },
  ];
  if (path.startsWith("/guarantees/")) return (data["/guarantees"] as Record<string, unknown>[])[0];
  if (path.startsWith("/consignments/")) return (data["/consignments"] as Record<string, unknown>[])[0];
  if (path.startsWith("/farmers/") && path.endsWith("/account")) return {
    farmerId: "usr-farmer",
    farmerName: "فلاح الربيع",
    collectorLabel: "حالب #C4",
    debtCents: 120000,
    guaranteeCapCents: 5000000,
    guaranteeRemainingCents: 4880000,
    balanceCents: -45000,
    balanceNegative: true,
    creditAllowed: true,
    consignmentCount: 3,
  };
  if (Object.prototype.hasOwnProperty.call(data, path)) return data[path];
  const base = path.split("?")[0];
  if (Object.prototype.hasOwnProperty.call(data, base)) return data[base];
  return [];
}

export function isMockApiEnabled() {
  return process.env.NEXT_PUBLIC_MOCK_API === "1";
}

export async function mockApiRequest<T>(path: string, method: string, body?: unknown): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 180));

  if (method === "POST" && path === "/auth/login") {
    const credentials = body as { phone: string; password: string };
    const found = users.find((item) => item.phone === credentials.phone && item.password === credentials.password);
    if (!found) throw { code: "UNAUTHORIZED", message: "رقم الهاتف أو كلمة المرور غير صحيحة", status: 401, details: [] };
    if (found.status === "PENDING") throw { code: "ACCOUNT_PENDING", message: "حسابك بانتظر موافقة مدير المكتب", status: 403, details: [] };
    if (found.status === "FROZEN") throw { code: "ACCOUNT_FROZEN", message: "حسابك مجمّد، يرجى التواصل مع الإدارة", status: 403, details: [] };
    const { password, ...user } = found;
    return { user, token: `mock-token-${found.role.toLowerCase()}` } as T;
  }

  if (method === "POST" && path === "/auth/register") {
    const registration = body as { fullName: string; role: string };
    return { userId: "usr-new", status: "PENDING", message: "طلبك بانتظار موافقة مدير المكتب", fullName: registration.fullName, role: registration.role } as T;
  }

  if (method === "GET" && path === "/auth/me") {
    if (typeof window === "undefined") throw { code: "UNAUTHORIZED", message: "غير مسجل دخول", status: 401, details: [] };
    // Prefer the cached login identity: several demo accounts share the same role,
    // and the rejected account must keep its own rejectionReason.
    let cached: LoginUser | null = null;
    try {
      const raw = window.localStorage.getItem("auth_user");
      if (raw) cached = JSON.parse(raw) as LoginUser;
    } catch { /* ignore malformed cache */ }
    const token = window.localStorage.getItem("auth_token");
    const role = token?.replace("mock-token-", "").toUpperCase();
    const found = (cached && users.find((item) => item.id === cached!.id))
      ?? users.find((item) => item.role === role)
      ?? users[0];
    const { password, ...user } = found;
    return user as T;
  }

  if (method === "POST" || method === "PATCH") {
    return { success: true, id: "mock-operation", status: "OK", message: "تمت العملية تجريبياً" } as T;
  }

  const result = seedKey(path);
  return result as T;
}

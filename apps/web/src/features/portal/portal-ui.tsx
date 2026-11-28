"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents, formatWeightKg } from "../../shared/lib/format";
import { StateBadge } from "../../shared/ui";

export type ApiRow = Record<string, unknown>;

export function errorMessage(caught: unknown, fallback: string) {
  return caught instanceof ApiError ? caught.message : fallback;
}

/** One list request per page, with a reload handle for mutations. */
export function usePortalList<T extends ApiRow>(path: string | undefined) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    if (!path) { setRows([]); setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const data = await api.get<unknown>(path);
      setRows(Array.isArray(data) ? data as T[] : data ? [data as T] : []);
    } catch (caught) {
      setError(errorMessage(caught, "تعذر تحميل البيانات"));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => { void reload(); }, [reload]);
  return { rows, loading, error, setError, reload };
}

export function PortalPanel({ title, note, action, children }: {
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel table-panel">
      <div className="panel-title"><h2>{title}</h2>{action}</div>
      {note && <div className="auth-warning">{note}</div>}
      {children}
    </section>
  );
}

const LABELS: Record<string, string> = {
  id: "المعرّف", dealId: "الصفقة", shipmentId: "الشحنة", farmerId: "الفلاح",
  farmerName: "الفلاح", collectorId: "الحالب", collectorLabel: "الحالب",
  status: "الحالة", recordStatus: "حالة الدفع", decision: "القرار",
  description: "الوصف", reason: "السبب", note: "ملاحظة", notes: "ملاحظات",
  reviewNote: "ملاحظة المراجعة", resolutionNote: "ملاحظة الحل",
  createdAt: "أنشئت", updatedAt: "آخر تحديث", resolvedAt: "تاريخ الحل",
  at: "التوقيت", receivedAt: "تاريخ الاستلام", paidAt: "تاريخ الدفع", dueDate: "تاريخ الاستحقاق",
  listedAt: "تاريخ الإدراج", expiresAt: "تنتهي في", leftAt: "الانطلاق",
  arrivedAt: "الوصول", confirmedAt: "التأكيد", signedAt: "التوقيع",
  validFrom: "سارية من", validTo: "سارية حتى", windowClosesAt: "إغلاق نافذة الاعتراض",
  autoConfirmAt: "التأكيد التلقائي", settledAt: "التسوية",
  fullName: "الاسم", phone: "الهاتف", companyName: "الشركة", role: "الدور",
  material: "المادة", vehicle: "المركبة", materialId: "المادة", materialName: "المادة", gradeId: "الدرجة", grade: "الدرجة",
  gradeName: "الدرجة", name: "الاسم", unit: "الوحدة", cleanliness: "النظافة",
  priceCents: "السعر", lockedPriceCents: "السعر المثبّت", grossCents: "الإجمالي",
  netCents: "الصافي", advanceCents: "السلفة", advanceAllowed: "سلفة مسموحة", commissionCents: "العمولة", penaltyCents: "الغرامة",
  amountCents: "المبلغ", heldCents: "المبلغ المحجوز", deductedCents: "المخصوم",
  capCents: "السقف", usedCents: "المستخدم", remainingCents: "المتبقي",
  debtCents: "الدين", balanceCents: "الرصيد", guaranteeCapCents: "سقف الكفالة",
  guaranteeRemainingCents: "المتبقي من الكفالة", closingBalanceCents: "الرصيد الختامي",
  brokerageBps: "الوساطة (bps)", consignmentBps: "الأمانة (bps)", collectorBps: "الحالب (bps)",
  expectedWeightKg: "الوزن المتوقع", loadedWeightKg: "وزن التحميل",
  receivedWeightKg: "وزن الاستلام", lockedWeightKg: "الوزن المثبّت",
  accountingWeightKg: "وزن المحاسبة", weightKg: "الوزن", totalKg: "الوزن الكلي",
  differenceKg: "الفرق", shortfallKg: "المتبقي للشاحنة", truckCapacityKg: "حمولة الشاحنة",
  toleranceBps: "سماحية (bps)", toleranceKg: "سماحية (كغ)",
  paymentTerms: "شروط الدفع", method: "الطريقة", reference: "المرجع",
  number: "رقم الفاتورة", currency: "العملة", invoiceId: "الفاتورة",
  invoiceNumber: "رقم الفاتورة", lineItems: "بنود الفاتورة", paymentId: "الدفعة",
  plateNumber: "رقم اللوحة", driverName: "السائق", deliveryZone: "منطقة التسليم",
  deliveryAddress: "عنوان التسليم", withinTolerance: "ضمن السماحية",
  wouldOpenDispute: "يفتح نزاعاً", estimatedHoldCents: "حجز تقديري",
  isRead: "مقروء", type: "النوع", title: "العنوان", message: "الرسالة",
  payoutAccount: "حساب الدفع", frozenUntil: "مجمّد حتى",
  balanceNegative: "رصيد سالب", creditAllowed: "ئتمان مسموح",
  consignmentCount: "عدد الأمانات", truckFull: "شاحنة مكتملة",
  company: "الشركة", value: "القيمة", key: "المفتاح",
  nationalId: "رقم الهوية", iban: "الآيبان", address: "العنوان",
  capitalStatus: "حالة رأس المال", capitalAmountCents: "رأس المال",
  requestedAmountCents: "المبلغ المطلوب", totalPoolCents: "إجمالي الصندوق",
  investedDealsCount: "صفقات شاركت فيها", paidProfitCents: "أرباح مدفوعة",
  pendingProfitCents: "أرباح مستحقة", dealStatus: "حالة الصفقة",
  shareBps: "حصتي من الصندوق (bps)", profitBaseCents: "ربح الصفقة",
  profitBps: "نسبة الربح (bps)", profitCents: "نصيبي من الربح",
  monthKey: "الشهر", runStatus: "حالة الدفعة", accountStatus: "حالة الحساب",
};

export function fieldLabel(key: string) {
  return LABELS[key] ?? key;
}

export function fieldValue(key: string, value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  if (typeof value === "number" && key.includes("Cents")) return formatMoneyCents(value);
  if (typeof value === "number" && key.includes("Kg")) return formatWeightKg(value);
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) return value.replace("T", " ").slice(0, 19);
  if (typeof value === "object") {
    const obj = value as ApiRow;
    if (key === "material") return [obj.name, obj.grade].filter(Boolean).join(" · ") || "—";
    if (key === "vehicle") return [obj.plateNumber, obj.driverName].filter(Boolean).join(" · ") || "—";
    return JSON.stringify(value);
  }
  return String(value);
}

export function PortalTableRows({ rows, columns, actions }: {
  rows: ApiRow[];
  columns: string[];
  actions?: (row: ApiRow) => ReactNode;
}) {
  return (
    <>
      <div className="table-wrap portal-table-wrap">
        <table className="portal-table">
          <thead><tr>{columns.map((c) => <th key={c}>{fieldLabel(c)}</th>)}{actions && <th>الإجراء</th>}</tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={String(row.id ?? index)}>
              {columns.map((c) => (
                <td
                  key={c}
                  data-label={fieldLabel(c)}
                  className={c === "balanceCents" && typeof row[c] === "number" && (row[c] as number) < 0 ? "negative-balance" : ""}
                >
                  {c === "status" || c === "recordStatus" ? <StateBadge value={row[c]} /> : fieldValue(c, row[c])}
                </td>
              ))}
              {actions && <td className="user-actions" data-label="الإجراء">{actions(row)}</td>}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {!rows.length && <div className="empty">لا توجد بيانات متاحة</div>}
    </>
  );
}

export function ActionDialog({ title, onClose, onSubmit, children, submitLabel = "حفظ العملية", wide = false }: {
  title: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
  children: ReactNode;
  submitLabel?: string;
  wide?: boolean;
}) {
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <form className={`dialog${wide ? " wide" : ""}`} role="dialog" aria-modal="true" onSubmit={onSubmit}>
        <div className="dialog-title"><h2>{title}</h2><button type="button" className="link" onClick={onClose}>إغلاق</button></div>
        {children}
        <button className="primary" type="submit">{submitLabel}</button>
      </form>
    </div>
  );
}

export function DetailDialog({ title, record, onClose }: {
  title: string;
  record: ApiRow | null;
  onClose: () => void;
}) {
  if (!record) return null;
  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true">
        <div className="dialog-title"><h2>{title}</h2><button type="button" className="link" onClick={onClose}>إغلاق</button></div>
        <div className="table-wrap"><table><tbody>
          {Object.entries(record).map(([key, value]) => (
            <tr key={key}><td><b>{fieldLabel(key)}</b></td><td dir="ltr">{fieldValue(key, value)}</td></tr>
          ))}
        </tbody></table></div>
      </div>
    </div>
  );
}

/** Media is a JSON endpoint (base64), not multipart. Returns the media id for evidence IDs. */
export async function uploadEvidence(file: File): Promise<{ id: string; name: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("تعذر قراءة الملف"));
    reader.readAsDataURL(file);
  });
  const contentBase64 = dataUrl.includes(",") ? dataUrl.slice(dataUrl.indexOf(",") + 1) : dataUrl;
  const media = await api.post<{ id: string }>("/media", { fileName: file.name, contentBase64 });
  return { id: media.id, name: file.name };
}

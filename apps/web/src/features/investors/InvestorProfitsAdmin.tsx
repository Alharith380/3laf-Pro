"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { AsyncBoundary, DataTable, StateBadge } from "../../shared/ui";

type Payout = Record<string, unknown> & {
  id: string;
  investorId: string;
  amountCents: number;
  status?: string;
  paidAt?: string | null;
};
type ProfitRun = Record<string, unknown> & {
  id: string;
  monthKey: string;
  status: string;
  totalCents: number;
  payouts?: Payout[];
};

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Monthly run: calculate a DRAFT, then finance approves and posts the ledger entries. */
export function InvestorProfitsAdmin({
  notify,
  viewerRole,
}: {
  notify: (message: string) => void;
  viewerRole?: string;
}) {
  const [rows, setRows] = useState<ProfitRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [monthKey, setMonthKey] = useState(currentMonthKey);
  const [detail, setDetail] = useState<ProfitRun | null>(null);
  const canFinance = viewerRole === "FINANCE_MANAGER";

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRows(await api.get<ProfitRun[]>("/investors/profit-runs"));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل دفعات الأرباح");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function createRun(event: FormEvent) {
    event.preventDefault();
    try {
      const run = await api.post<ProfitRun>("/investors/profit-runs", { monthKey });
      notify(`حُسبت أرباح ${run.monthKey} بقيمة ${formatMoneyCents(run.totalCents)}`);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر حساب أرباح الشهر");
    }
  }

  async function approve(run: ProfitRun) {
    try {
      await api.post(`/investors/profit-runs/${run.id}/approve`, {});
      notify(`صُرفت أرباح ${run.monthKey}`);
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر اعتماد دفعة الأرباح");
    }
  }

  async function openDetail(id: string) {
    try {
      setDetail(await api.get<ProfitRun>(`/investors/profit-runs/${id}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل تفاصيل الدفعة");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>الأرباح الشهرية للمستثمرين</h2><small>ربح الصفقة = قيمتها × 10%، ونصيب المستثمر = 20% من حصته في الصندوق.</small></div>
          <form onSubmit={createRun} style={{ display: "flex", gap: 12, alignItems: "flex-end", marginBottom: 16 }}>
            <label>الشهر (YYYY-MM)
              <input value={monthKey} onChange={(event) => setMonthKey(event.target.value)} placeholder="2026-11" required />
            </label>
            <button className="primary" type="submit">حساب مستحقات الشهر</button>
          </form>
          {rows.length ? (
            <DataTable headers={["الشهر", "الإجمالي", "الحالة", "عدد المستثمرين", "الإجراء"]}>
              {rows.map((run) => (
                <tr key={run.id}>
                  <td><b dir="ltr">{run.monthKey}</b></td>
                  <td>{formatMoneyCents(run.totalCents)}</td>
                  <td><StateBadge value={run.status} /></td>
                  <td>{run.payouts?.length ?? 0}</td>
                  <td className="user-actions">
                    <button className="link" onClick={() => void openDetail(run.id)}>البنود</button>
                    {canFinance && run.status === "DRAFT" && (
                      <button className="link" onClick={() => void approve(run)}>اعتماد وصرف</button>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          ) : <div className="empty">لا توجد دفعات أرباح بعد — احسب مستحقات شهر من النموذج أعلاه</div>}
        </section>
      </AsyncBoundary>
      {detail && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetail(null); }}>
          <div className="dialog wide" role="dialog" aria-modal="true">
            <div className="dialog-title"><h2>بنود أرباح {detail.monthKey}</h2><button type="button" className="link" onClick={() => setDetail(null)}>إغلاق</button></div>
            {(detail.payouts?.length ?? 0) > 0 ? (
              <DataTable headers={["المستثمر", "المستحق", "الحالة", "تاريخ الصرف"]}>
                {detail.payouts!.map((payout) => (
                  <tr key={payout.id}>
                    <td dir="ltr">{payout.investorId}</td>
                    <td>{formatMoneyCents(payout.amountCents)}</td>
                    <td><StateBadge value={payout.status} /></td>
                    <td>{payout.paidAt ?? "—"}</td>
                  </tr>
                ))}
              </DataTable>
            ) : <div className="empty">لا توجد بنود</div>}
          </div>
        </div>
      )}
    </>
  );
}

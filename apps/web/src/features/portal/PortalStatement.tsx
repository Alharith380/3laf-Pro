"use client";

import { useState, type FormEvent } from "react";
import { api } from "../../lib/api";
import type { LoginUser } from "../../lib/auth";
import { formatMoneyCents } from "../../shared/lib/format";
import { portalCan } from "../../shared/lib/permissions";
import { ActionDialog, errorMessage, PortalPanel, PortalTableRows, usePortalList, type ApiRow } from "./portal-ui";

type Statement = ApiRow & { lines?: ApiRow[] };

export default function PortalStatement({ user, notify }: { user: LoginUser | null; notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<Statement>(user?.id ? `/ledger/statement?partyId=${user.id}` : undefined);
  const [dialog, setDialog] = useState(false);
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const statement = rows[0];
  const lines = Array.isArray(statement?.lines) ? statement.lines : [];

  async function submitPayout(event: FormEvent) {
    event.preventDefault();
    try {
      const result = await api.post<{ payoutAccount: string; frozenUntil?: string; message?: string }>("/me/payout-account", { account, password });
      notify(result.message ?? "تم تحديث حساب الدفع");
      setDialog(false);
      setAccount("");
      setPassword("");
      await reload();
    } catch (caught) {
      setError(errorMessage(caught, "تعذر تحديث حساب الدفع"));
    }
  }

  return (
    <>
      <PortalPanel title="كشف الحساب" note={statement ? `الرصيد الختامي: ${formatMoneyCents(statement.closingBalanceCents)}` : undefined}
        action={portalCan(user?.role, "payout-account") && <button className="primary" onClick={() => setDialog(true)}>تغيير حساب الدفع</button>}>
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الكشف...</div> : (
          lines.length ? <PortalTableRows rows={lines} columns={["date", "reference", "note", "debit", "credit", "amountCents", "runningCents"]} />
            : <div className="empty">لا توجد حركات لهذا الطرف</div>
        )}
      </PortalPanel>
      {dialog && (
        <ActionDialog title="تغيير حساب الدفع" onClose={() => setDialog(false)} onSubmit={submitPayout} submitLabel="تحديث الحساب">
          <div className="auth-warning">تُجمّد التسويات المجدولة القريبة 24 ساعة بعد تغيير الحساب حمايةً لأموالك.</div>
          <label>رقم الحساب الجديد<input value={account} onChange={(event) => setAccount(event.target.value)} required /></label>
          <label>كلمة المرور للتأكيد<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        </ActionDialog>
      )}
    </>
  );
}

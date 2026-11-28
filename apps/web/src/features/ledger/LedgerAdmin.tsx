"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "../../lib/api";
import { formatMoneyCents } from "../../shared/lib/format";
import { getCachedRole } from "../../shared/lib/auth-store";
import { can } from "../../shared/lib/permissions";
import { AsyncBoundary, DataTable } from "../../shared/ui";

type Entry = Record<string, unknown> & { id: string };
type Account = Record<string, unknown> & { id: string; code?: string };

export default function LedgerAdmin() {
  const [rows, setRows] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [account, setAccount] = useState("");
  const [reference, setReference] = useState("");
  const [selected, setSelected] = useState<Entry | null>(null);
  const [reason, setReason] = useState("");
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [balance, setBalance] = useState<Record<string, unknown> | null>(null);
  const [balanceParty, setBalanceParty] = useState("");
  const role = getCachedRole();

  async function load() {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (account) params.set("account", account);
    if (reference) params.set("reference", reference);
    try {
      setRows(await api.get<Entry[]>(`/ledger/entries${params.size ? `?${params.toString()}` : ""}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر تحميل القيود");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  useEffect(() => {
    api.get<Account[]>("/ledger/accounts").then(setAccounts).catch(() => setAccounts([]));
  }, []);

  async function queryBalance(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (account) params.set("account", account);
    if (balanceParty) params.set("partyId", balanceParty);
    try {
      setBalance(await api.get<Record<string, unknown>>(`/ledger/balance${params.size ? `?${params.toString()}` : ""}`));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر حساب الرصيد");
    }
  }

  async function reverse(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await api.post("/ledger/reverse", { entryId: selected.id, reason });
      setSelected(null);
      setReason("");
      await load();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "تعذر إنشاء القيد العكسي");
    }
  }

  return (
    <>
      <AsyncBoundary loading={loading} error={error}>
        <section className="panel table-panel">
          <div className="panel-title"><h2>دفتر الأستاذ — قراءة القيود</h2><button className="primary" onClick={load}>تحديث</button></div>
          <div className="filters ledger-filters">
            <label><input value={account} onChange={(event) => setAccount(event.target.value)} placeholder="الحساب" list="ledger-accounts" /></label>
            <label><input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="المرجع" /></label>
            <span />
            <button onClick={load}>تطبيق الفلاتر</button>
          </div>
          <datalist id="ledger-accounts">{accounts.map((item) => <option key={item.id} value={String(item.code ?? item.id)}>{String(item.label ?? "")}</option>)}</datalist>
          <DataTable headers={["التاريخ", "المدين", "الدائن", "المبلغ", "المرجع", "الإجراء"]}>
            {rows.map((entry) => (
              <tr key={entry.id}>
                <td>{String(entry.date ?? "—")}</td>
                <td>{String(entry.debit ?? "—")}</td>
                <td>{String(entry.credit ?? "—")}</td>
                <td>{typeof entry.amountCents === "number" ? formatMoneyCents(entry.amountCents) : "—"}</td>
                <td>{String(entry.reference ?? "—")}</td>
                <td>{can(role, "reverse-ledger") && <button className="link" onClick={() => { setSelected(entry); setReason(""); }}>قيد عكسي</button>}</td>
              </tr>
            ))}
          </DataTable>
          {!rows.length && <div className="empty">لا توجد قيود مطابقة</div>}
        </section>
        <section className="panel table-panel">
          <div className="panel-title"><h2>دليل الحسابات والرصيد</h2><small>الرصيد محسوب من القيود دائماً وليس حقلاً مخزناً.</small></div>
          <form className="filters ledger-filters" onSubmit={queryBalance}>
            <label><input value={balanceParty} onChange={(event) => setBalanceParty(event.target.value)} placeholder="معرّف الطرف (اختياري)" /></label>
            <span /><span />
            <button type="submit">حساب الرصيد للحساب المفلتر</button>
          </form>
          {balance && (
            <div className="note">
              الرصيد: {typeof balance.balanceCents === "number" ? formatMoneyCents(balance.balanceCents) : "—"} ·
              عدد القيود: {String(balance.entryCount ?? 0)} ·
              مدين: {typeof balance.debitTotalCents === "number" ? formatMoneyCents(balance.debitTotalCents) : "—"} ·
              دائن: {typeof balance.creditTotalCents === "number" ? formatMoneyCents(balance.creditTotalCents) : "—"}
            </div>
          )}
          {accounts.length ? (
            <DataTable headers={["الرمز", "البيان", "الطرف"]}>
              {accounts.map((item) => (
                <tr key={item.id}><td><b>{String(item.code ?? item.id)}</b></td><td>{String(item.label ?? "—")}</td><td>{String(item.partyId ?? "—")}</td></tr>
              ))}
            </DataTable>
          ) : <div className="empty">لا توجد حسابات معرفة</div>}
        </section>
      </AsyncBoundary>
      {selected && (
        <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <form className="dialog" onSubmit={reverse}>
            <div className="dialog-title"><h2>قيد عكسي للمعاملة الأصلية</h2><button type="button" className="link" onClick={() => setSelected(null)}>إغلاق</button></div>
            <label>سبب القيد العكسي<textarea value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
            <button className="primary" type="submit">إنشاء قيد عكسي</button>
          </form>
        </div>
      )}
    </>
  );
}

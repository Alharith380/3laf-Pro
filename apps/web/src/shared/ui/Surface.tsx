"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";
import { labelTableRows } from "./label-table-rows";
import styles from "./Surface.module.css";

export function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className={styles.pageHeading}>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn(styles.panel, className)}>
      {(title || action) && <div className={styles.panelTitle}>{title && <h2>{title}</h2>}{action}</div>}
      {children}
    </section>
  );
}

export function StatCards({ stats }: { stats: Array<{ label: string; value: ReactNode; hint?: string }> }) {
  return (
    <div className={styles.stats}>
      {stats.map((stat) => (
        <div className={styles.stat} key={stat.label}>
          <span>{stat.label}</span>
          <strong>{stat.value}</strong>
          {stat.hint && <small>{stat.hint}</small>}
        </div>
      ))}
    </div>
  );
}

export function Tabs<T extends string>({ items, value, onChange }: { items: Array<{ value: T; label: string }>; value: T; onChange: (value: T) => void }) {
  return (
    <div className={styles.tabs} role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          className={cn(styles.tab, value === item.value && styles.selected)}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function DataTable({ headers, children, className }: { headers: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn(styles.tableWrap, className)}>
      <table className={styles.table}>
        <thead><tr>{headers.map((header, index) => <th key={index}>{header}</th>)}</tr></thead>
        <tbody>{labelTableRows(children, headers)}</tbody>
      </table>
    </div>
  );
}

export function StateBlock({ tone = "loading", title, children }: { tone?: "loading" | "error" | "empty"; title: string; children?: ReactNode }) {
  return (
    <div className={cn(styles.state, tone === "error" && styles.error)} role={tone === "error" ? "alert" : "status"}>
      {tone === "loading" && <Icon name="spinner" size={22} />}
      <b>{title}</b>
      {children && <span>{children}</span>}
    </div>
  );
}

export function Pagination({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className={styles.pagination}>
      <small>صفحة {page} من {pages} · {total} نتيجة</small>
      <div>
        <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="الصفحة السابقة"><Icon name="chevronRight" size={16} /></button>
        <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="الصفحة التالية"><Icon name="chevronLeft" size={16} /></button>
      </div>
    </div>
  );
}

export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label={title} style={wide ? { width: "min(760px, 100%)" } : undefined}>
        <div className={styles.dialogTitle}><h2>{title}</h2><button type="button" className="link" onClick={onClose}>إغلاق</button></div>
        {children}
      </div>
    </div>
  );
}

export function DialogGrid({ children }: { children: ReactNode }) {
  return <div className={styles.dialogGrid}>{children}</div>;
}

export function Note({ children }: { children: ReactNode }) {
  return <div className={styles.note}>{children}</div>;
}

export function Toast({ message }: { message: string }) {
  if (!message) return null;
  return <div className={styles.toast} role="status">{message}</div>;
}

export function Status({ value, tone }: { value: unknown; tone?: "success" | "warning" | "danger" | "moving" }) {
  const text = value == null ? "—" : String(value);
  const computed = tone ?? (/REJECT|CANCEL|FROZEN|MISMATCH|FAILED|UNKNOWN|NOT_FOUND|EXPIRED|DISPUTE/.test(text)
    ? "danger"
    : /PENDING|WARNING|WAIT|RELIST|PARTIAL|DEFERRED|REVIEW|UNDER/.test(text)
      ? "warning"
      : /TRANSIT|LOADING|CONFIRM|LISTED|VERIFIED|ACTIVE/.test(text) ? "moving" : "success");
  return <span className={`status ${computed}`}>{text}</span>;
}

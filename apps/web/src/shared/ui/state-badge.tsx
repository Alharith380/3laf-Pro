"use client";

export function StateBadge({ value }: { value: unknown }) {
  const text = value == null ? "—" : String(value);
  const danger = /REJECT|CANCEL|FROZEN|MISMATCH|FAILED|UNKNOWN|NOT_FOUND|EXPIRED|DISPUTE/.test(text);
  const warning = /PENDING|WARNING|WAIT|RELIST|PARTIAL|DEFERRED|REVIEW|UNDER/.test(text);
  const moving = /TRANSIT|LOADING|CONFIRM|LISTED|VERIFIED|ACTIVE/.test(text);
  return <span className={`status ${danger ? "danger" : warning ? "warning" : moving ? "moving" : ""}`}>{text}</span>;
}

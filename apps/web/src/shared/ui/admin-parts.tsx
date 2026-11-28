"use client";

import type { AdminPageKey } from "../shell/navigation";
import type { Row } from "../shell/admin-page-details";
import { PageHeading, StatCards, Status } from "./Surface";

/** Shared building blocks for the admin feature pages. */
export type AdminHeading = { title: string; subtitle?: string };

export function AdminPageHeading({ page }: { page: AdminHeading }) {
  return <PageHeading title={page.title} subtitle={page.subtitle} />;
}

export function AdminStatCards({ stats }: { stats: [string, string][] }) {
  return <StatCards stats={stats.map(([label, value]) => ({ label, value }))} />;
}

export function AdminStatus({ children }: { children: string }) {
  const danger = children.includes("مرفوض") || children.includes("موقوف");
  const warning = children.includes("مراجعة") || children.includes("انتظار") || children.includes("معلّقة");
  const moving = children.includes("النقل") || children.includes("جاهزة");
  return <Status value={children} tone={danger ? "danger" : warning ? "warning" : moving ? "moving" : "success"} />;
}

export type ApiRecord = Record<string, unknown>;

export function textValue(value: unknown, fallback = "—") {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function apiRows(records: unknown, pageKey: AdminPageKey): Row[] {
  if (!Array.isArray(records)) return [];
  return records.slice(0, 20).map((item) => {
    const record = item as ApiRecord;
    switch (pageKey) {
      case "shipments":
        return [
          textValue(record.id ?? record.shipmentNumber),
          textValue(record.traderName ?? record.trader),
          textValue(record.weightKg ? `${Number(record.weightKg) / 1000} طن` : record.quantity),
          textValue(record.location ?? record.origin),
          textValue(record.status),
          "عرض التفاصيل",
        ];
      case "users":
        return [
          textValue(record.fullName),
          textValue(record.phone),
          textValue(record.role),
          textValue(record.updatedAt ?? record.lastActivity),
          textValue(record.status),
          "تعديل",
        ];
      case "orders":
        return [
          textValue(record.id ?? record.dealNumber),
          textValue(record.crusherName ?? record.partyName),
          textValue(record.quantity ?? record.weightKg),
          textValue(record.amountCents ? `${Number(record.amountCents) / 100} $` : record.amount),
          textValue(record.status),
          "عرض التفاصيل",
        ];
      case "delivery":
        return [
          textValue(record.id ?? record.dealId),
          textValue(record.transporterName ?? record.driverName),
          textValue(record.route),
          textValue(record.expectedAt),
          textValue(record.status),
          "عرض التفاصيل",
        ];
      case "ledger":
        return [
          textValue(record.id ?? record.entryNumber),
          textValue(record.description),
          textValue(record.account),
          textValue(record.debitCents ? `${Number(record.debitCents) / 100} $` : "0 $"),
          textValue(record.creditCents ? `${Number(record.creditCents) / 100} $` : "0 $"),
          textValue(record.balanceCents ? `${Number(record.balanceCents) / 100} $` : "—"),
        ];
      case "settlements":
        return [
          textValue(record.id ?? record.settlementNumber),
          textValue(record.totalCents ? `${Number(record.totalCents) / 100} $` : record.total),
          textValue(record.commissionCents ? `${Number(record.commissionCents) / 100} $` : record.commission),
          textValue(record.netCents ? `${Number(record.netCents) / 100} $` : record.net),
          textValue(record.status),
          "عرض التفاصيل",
        ];
      case "guarantees":
        return [
          textValue(record.collectorName ?? record.collectorId),
          textValue(record.capCents ? `${Number(record.capCents) / 100} $` : record.limitCents),
          textValue(record.usedCents ? `${Number(record.usedCents) / 100} $` : "0 $"),
          textValue(record.remainingCents ? `${Number(record.remainingCents) / 100} $` : "—"),
          textValue(record.status),
          "عرض التفاصيل",
        ];
      default:
        return Object.values(record).slice(0, 6).map((value) => textValue(value));
    }
  });
}

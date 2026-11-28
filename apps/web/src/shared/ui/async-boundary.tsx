"use client";

import type { ReactNode } from "react";

export function AsyncBoundary({
  loading,
  error,
  empty,
  children,
}: {
  loading: boolean;
  error?: string;
  empty?: boolean;
  children: ReactNode;
}) {
  if (loading) return <div className="async-state" role="status">جارٍ تحميل البيانات...</div>;
  if (error) return <div className="auth-error" role="alert">{error}</div>;
  if (empty) return <div className="empty-state">لا توجد بيانات متاحة</div>;
  return <>{children}</>;
}

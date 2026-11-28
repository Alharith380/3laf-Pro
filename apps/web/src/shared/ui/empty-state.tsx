"use client";

export function EmptyState({ title = "لا توجد بيانات", description }: { title?: string; description?: string }) {
  return (
    <div className="empty-state">
      <b>{title}</b>
      {description && <span>{description}</span>}
    </div>
  );
}

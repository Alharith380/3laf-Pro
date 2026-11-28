"use client";

import { useState } from "react";
import { api } from "../../lib/api";
import { errorMessage, PortalPanel, PortalTableRows, usePortalList, type ApiRow, DetailDialog } from "./portal-ui";

export default function PortalNotifications({ notify }: { notify: (message: string) => void }) {
  const { rows, loading, error, setError, reload } = usePortalList<ApiRow>("/notifications");
  const [detail, setDetail] = useState<ApiRow | null>(null);

  async function markRead(row: ApiRow) {
    try {
      await api.patch(`/notifications/${row.id}/read`, {});
      notify("تم تحديد الإشعار كمقروء");
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر تحديث الإشعار")); }
  }

  async function markAll() {
    try {
      const result = await api.patch<{ updated: number }>("/notifications/read-all", {});
      notify(`تم تحديد ${result.updated} إشعاراً كمقروء`);
      await reload();
    } catch (caught) { setError(errorMessage(caught, "تعذر تحديث الإشعارات")); }
  }

  return (
    <>
      <PortalPanel title="الإشعارات" note={loading ? undefined : `${rows.filter((row) => row.isRead === false).length} إشعار غير مقروء`}
        action={<button className="primary" onClick={() => void markAll()}>تحديد الكل كمقروء</button>}>
        {error ? <div className="auth-error" role="alert">{error}</div> : loading ? <div className="async-state">جارٍ تحميل الإشعارات...</div> : (
          <PortalTableRows rows={rows} columns={["type", "title", "message", "isRead", "createdAt"]}
            actions={(row) => (
              <>
                <button className="link" onClick={() => setDetail(row)}>تفاصيل</button>
                {row.isRead === false && <button className="link" onClick={() => void markRead(row)}>تحديد كمقروء</button>}
              </>
            )} />
        )}
      </PortalPanel>
      <DetailDialog title="تفاصيل الإشعار" record={detail} onClose={() => setDetail(null)} />
    </>
  );
}

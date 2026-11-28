// AUTO-GENERATED from contracts/openapi.yaml. Do not edit manually.

export const API_ENDPOINTS = [
  {
    "method": "POST",
    "path": "/auth/register"
  },
  {
    "method": "POST",
    "path": "/auth/login"
  },
  {
    "method": "GET",
    "path": "/auth/me"
  },
  {
    "method": "PATCH",
    "path": "/auth/me"
  },
  {
    "method": "POST",
    "path": "/auth/change-password"
  },
  {
    "method": "POST",
    "path": "/auth/recheck-password"
  },
  {
    "method": "POST",
    "path": "/auth/resubmit"
  },
  {
    "method": "GET",
    "path": "/users?role=&status=&q="
  },
  {
    "method": "POST",
    "path": "/users"
  },
  {
    "method": "GET",
    "path": "/users/:id"
  },
  {
    "method": "PATCH",
    "path": "/users/:id"
  },
  {
    "method": "POST",
    "path": "/users/:id/approve"
  },
  {
    "method": "POST",
    "path": "/users/:id/reject"
  },
  {
    "method": "POST",
    "path": "/users/:id/reset-password"
  },
  {
    "method": "PATCH",
    "path": "/users/:id/status"
  },
  {
    "method": "GET",
    "path": "/users/:id/activity"
  },
  {
    "method": "GET",
    "path": "/investors?status="
  },
  {
    "method": "GET",
    "path": "/investors/me"
  },
  {
    "method": "GET",
    "path": "/investors/me/deals?from=&to="
  },
  {
    "method": "GET",
    "path": "/investors/me/profits"
  },
  {
    "method": "GET",
    "path": "/investors/profit-runs"
  },
  {
    "method": "POST",
    "path": "/investors/profit-runs"
  },
  {
    "method": "GET",
    "path": "/investors/profit-runs/:id"
  },
  {
    "method": "POST",
    "path": "/investors/profit-runs/:id/approve"
  },
  {
    "method": "GET",
    "path": "/investors/:id"
  },
  {
    "method": "POST",
    "path": "/investors/:id/approve"
  },
  {
    "method": "POST",
    "path": "/investors/:id/reject"
  },
  {
    "method": "POST",
    "path": "/investors/:id/post-capital"
  },
  {
    "method": "GET",
    "path": "/materials?status="
  },
  {
    "method": "POST",
    "path": "/materials"
  },
  {
    "method": "PATCH",
    "path": "/materials/:id"
  },
  {
    "method": "POST",
    "path": "/materials/:id/grades"
  },
  {
    "method": "PATCH",
    "path": "/materials/:id/grades/:gradeId"
  },
  {
    "method": "GET",
    "path": "/prices?materialId=&gradeId="
  },
  {
    "method": "POST",
    "path": "/prices"
  },
  {
    "method": "GET",
    "path": "/prices/history?materialId=&gradeId=&from=&to="
  },
  {
    "method": "GET",
    "path": "/prices/trend?materialId=&gradeId="
  },
  {
    "method": "GET",
    "path": "/credit"
  },
  {
    "method": "GET",
    "path": "/credit/:crusherId"
  },
  {
    "method": "PATCH",
    "path": "/credit/:crusherId"
  },
  {
    "method": "POST",
    "path": "/credit/:crusherId/freeze"
  },
  {
    "method": "GET",
    "path": "/settings/policies?key=&at="
  },
  {
    "method": "POST",
    "path": "/settings/policies"
  },
  {
    "method": "GET",
    "path": "/shipments?status="
  },
  {
    "method": "POST",
    "path": "/shipments"
  },
  {
    "method": "GET",
    "path": "/shipments/:id"
  },
  {
    "method": "PATCH",
    "path": "/shipments/:id"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/verify"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/verify-override"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/review"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/list"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/relist-request"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/relist"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/withdraw"
  },
  {
    "method": "POST",
    "path": "/shipments/:id/cancel"
  },
  {
    "method": "GET",
    "path": "/shipments/expiring"
  },
  {
    "method": "POST",
    "path": "/media"
  },
  {
    "method": "GET",
    "path": "/media/:id"
  },
  {
    "method": "GET",
    "path": "/health"
  },
  {
    "method": "GET",
    "path": "/market?materialId=&gradeId=&minWeightKg=&maxWeightKg="
  },
  {
    "method": "GET",
    "path": "/market/:shipmentId"
  },
  {
    "method": "POST",
    "path": "/deals/book"
  },
  {
    "method": "GET",
    "path": "/deals"
  },
  {
    "method": "GET",
    "path": "/deals/:id"
  },
  {
    "method": "POST",
    "path": "/deals/:id/approve"
  },
  {
    "method": "POST",
    "path": "/deals/:id/cancel"
  },
  {
    "method": "GET",
    "path": "/deals/:id/statement"
  },
  {
    "method": "GET",
    "path": "/delivery?status=&dealId="
  },
  {
    "method": "POST",
    "path": "/delivery/:dealId/load"
  },
  {
    "method": "POST",
    "path": "/delivery/:dealId/receive"
  },
  {
    "method": "POST",
    "path": "/delivery/:dealId/confirm"
  },
  {
    "method": "POST",
    "path": "/delivery/:dealId/confirm-on-behalf"
  },
  {
    "method": "GET",
    "path": "/delivery/:dealId"
  },
  {
    "method": "GET",
    "path": "/delivery/:dealId/preview?receivedWeightKg="
  },
  {
    "method": "GET",
    "path": "/disputes?status="
  },
  {
    "method": "POST",
    "path": "/disputes"
  },
  {
    "method": "GET",
    "path": "/disputes/:id"
  },
  {
    "method": "POST",
    "path": "/disputes/:id/review"
  },
  {
    "method": "POST",
    "path": "/disputes/:id/evidence"
  },
  {
    "method": "POST",
    "path": "/disputes/:id/reopen-window"
  },
  {
    "method": "GET",
    "path": "/ledger/accounts"
  },
  {
    "method": "GET",
    "path": "/ledger/entries?account=&reference=&from=&to="
  },
  {
    "method": "GET",
    "path": "/ledger/balance"
  },
  {
    "method": "GET",
    "path": "/ledger/statement"
  },
  {
    "method": "POST",
    "path": "/ledger/reverse"
  },
  {
    "method": "GET",
    "path": "/payments?partyId=&status="
  },
  {
    "method": "POST",
    "path": "/payments"
  },
  {
    "method": "GET",
    "path": "/payments/:id"
  },
  {
    "method": "POST",
    "path": "/payments/:id/confirm"
  },
  {
    "method": "POST",
    "path": "/payments/:id/result"
  },
  {
    "method": "GET",
    "path": "/payments/suspense"
  },
  {
    "method": "GET",
    "path": "/commissions?type=&from=&to="
  },
  {
    "method": "GET",
    "path": "/commissions/rates"
  },
  {
    "method": "PATCH",
    "path": "/commissions/rates"
  },
  {
    "method": "GET",
    "path": "/commissions/rates/history"
  },
  {
    "method": "GET",
    "path": "/settlements?status=&dueDate="
  },
  {
    "method": "GET",
    "path": "/settlements/dues"
  },
  {
    "method": "GET",
    "path": "/settlements/:id"
  },
  {
    "method": "POST",
    "path": "/settlements/:id/execute"
  },
  {
    "method": "POST",
    "path": "/settlements/:id/approve"
  },
  {
    "method": "GET",
    "path": "/settlements/:id/statements"
  },
  {
    "method": "POST",
    "path": "/me/payout-account"
  },
  {
    "method": "GET",
    "path": "/farmers"
  },
  {
    "method": "POST",
    "path": "/farmers"
  },
  {
    "method": "GET",
    "path": "/farmers/me/account"
  },
  {
    "method": "GET",
    "path": "/farmers/:id/account"
  },
  {
    "method": "POST",
    "path": "/farmers/feed-requests"
  },
  {
    "method": "GET",
    "path": "/farmers/aggregated-orders"
  },
  {
    "method": "GET",
    "path": "/guarantees"
  },
  {
    "method": "POST",
    "path": "/guarantees"
  },
  {
    "method": "GET",
    "path": "/guarantees/:id"
  },
  {
    "method": "POST",
    "path": "/guarantees/:id/sign"
  },
  {
    "method": "POST",
    "path": "/guarantees/:id/collect"
  },
  {
    "method": "POST",
    "path": "/guarantees/:id/call"
  },
  {
    "method": "GET",
    "path": "/consignments"
  },
  {
    "method": "POST",
    "path": "/consignments"
  },
  {
    "method": "GET",
    "path": "/consignments/:id"
  },
  {
    "method": "POST",
    "path": "/consignments/:id/list"
  },
  {
    "method": "POST",
    "path": "/consignments/:id/settle"
  },
  {
    "method": "GET",
    "path": "/notifications?unread="
  },
  {
    "method": "PATCH",
    "path": "/notifications/:id/read"
  },
  {
    "method": "PATCH",
    "path": "/notifications/read-all"
  },
  {
    "method": "GET",
    "path": "/reports/dashboard"
  },
  {
    "method": "GET",
    "path": "/reports/:name?from=&to=&groupBy="
  },
  {
    "method": "GET",
    "path": "/reports/:name/export?format="
  },
  {
    "method": "GET",
    "path": "/audit-logs?userId=&entityType=&from=&to="
  },
  {
    "method": "POST",
    "path": "/admin/name-views"
  }
] as const;

export const ENUMS = [] as const;

export type ApiMethod = (typeof API_ENDPOINTS)[number]['method'];
export type ApiPath = (typeof API_ENDPOINTS)[number]['path'];

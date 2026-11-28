export type AdminRole = "OWNER" | "OFFICE_MANAGER" | "FINANCE_MANAGER";

export type AdminAction =
  | "approve-user"
  | "reject-user"
  | "reset-password"
  | "set-user-status"
  | "create-user"
  | "view-office-users"
  | "approve-shipment"
  | "reject-shipment"
  | "verify-override"
  | "relist-shipment"
  | "approve-deal"
  | "cancel-deal"
  | "confirm-delivery"
  | "load-delivery"
  | "call-guarantee"
  | "create-guarantee"
  | "edit-material"
  | "link-farmer"
  | "view-aggregated-orders"
  | "view-user-activity"
  | "view-suspense"
  | "view-dues"
  | "view-rate-history"
  | "create-payment"
  | "confirm-payment"
  | "payment-result"
  | "reverse-ledger"
  | "update-commission-rate"
  | "execute-settlement"
  | "approve-settlement"
  | "reopen-dispute"
  | "update-credit"
  | "freeze-credit"
  | "update-settings"
  | "view-audit";

/** Office accounts are the three admin roles; field accounts are the portal roles. */
export const OFFICE_ROLES: readonly AdminRole[] = ["OWNER", "OFFICE_MANAGER", "FINANCE_MANAGER"];
export const FIELD_ROLES = ["TRADER", "CRUSHER", "FARMER", "MILK_COLLECTOR", "INVESTOR"] as const;

const roleActions: Record<AdminRole, AdminAction[]> = {
  OWNER: [
    "approve-deal", "cancel-deal", "reverse-ledger",
    "update-commission-rate", "approve-settlement", "reopen-dispute",
    "update-credit", "freeze-credit", "update-settings", "view-audit",
    "create-user", "view-office-users", "edit-material", "view-user-activity",
    "view-dues", "view-rate-history", "view-aggregated-orders",
  ],
  OFFICE_MANAGER: [
    "approve-user", "reject-user", "set-user-status", "reset-password",
    "approve-shipment", "reject-shipment", "verify-override", "relist-shipment",
    "approve-deal", "cancel-deal", "confirm-delivery", "load-delivery", "reopen-dispute",
    "freeze-credit", "view-audit", "create-user", "view-office-users",
    "link-farmer", "view-user-activity", "view-rate-history", "view-aggregated-orders",
    "create-guarantee",
  ],
  FINANCE_MANAGER: [
    "create-payment", "confirm-payment", "payment-result", "reverse-ledger",
    "execute-settlement", "freeze-credit", "view-audit", "call-guarantee",
    "view-user-activity", "view-suspense", "view-dues", "view-rate-history",
  ],
};

export function can(role: string, action: AdminAction) {
  return (roleActions[role as AdminRole] ?? []).includes(action);
}

/** Field-side actions — UI gating only; the server remains the authority. */
export type PortalAction =
  | "create-shipment"
  | "edit-shipment"
  | "verify-shipment"
  | "relist-shipment"
  | "withdraw-shipment"
  | "cancel-shipment"
  | "book-deal"
  | "cancel-deal"
  | "receive-delivery"
  | "confirm-delivery"
  | "open-dispute"
  | "add-evidence"
  | "sign-guarantee"
  | "collect-guarantee"
  | "feed-request"
  | "create-consignment"
  | "payout-account"
  | "read-notifications";

const portalRoleActions: Record<string, PortalAction[]> = {
  TRADER: [
    "create-shipment", "edit-shipment", "verify-shipment", "relist-shipment",
    "withdraw-shipment", "cancel-shipment", "cancel-deal", "add-evidence",
    "payout-account", "read-notifications",
  ],
  CRUSHER: [
    "book-deal", "cancel-deal", "receive-delivery", "confirm-delivery",
    "open-dispute", "add-evidence", "payout-account", "read-notifications",
  ],
  FARMER: [
    "book-deal", "cancel-deal", "add-evidence", "feed-request",
    "create-consignment", "payout-account", "read-notifications",
  ],
  MILK_COLLECTOR: [
    "sign-guarantee", "collect-guarantee", "add-evidence",
    "payout-account", "read-notifications",
  ],
  INVESTOR: ["payout-account", "read-notifications"],
};

export function portalCan(role: string | undefined, action: PortalAction): boolean {
  return (portalRoleActions[role ?? ""] ?? []).includes(action);
}

/** The finance manager must never see any office/management account. */
export function visibleUserRoles(role: string): readonly string[] {
  return can(role, "view-office-users") ? [...OFFICE_ROLES, ...FIELD_ROLES] : FIELD_ROLES;
}

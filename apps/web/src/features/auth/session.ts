import type { LoginUser } from "../../lib/auth";
export { saveSession, clearSession, cachedUser, isAdminRole, ADMIN_ROLES } from "../../shared/lib/session";
import { isAdminRole } from "../../shared/lib/session";

/** Single source of truth for post-login navigation. */
export function landingRoute(user: Pick<LoginUser, "role" | "status">): string {
  if (user.status === "REJECTED") return "/auth/resubmit";
  if (user.status === "PENDING") return "/account-pending";
  if (user.status === "FROZEN") return "/account-frozen";
  return isAdminRole(user.role) ? "/admin" : "/portal";
}

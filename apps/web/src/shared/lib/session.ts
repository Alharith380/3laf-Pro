import type { LoginUser } from "../../lib/auth";

export const TOKEN_KEY = "auth_token";
export const USER_KEY = "auth_user";
export const ADMIN_ROLES = ["OWNER", "OFFICE_MANAGER", "FINANCE_MANAGER"] as const;

export function saveSession(token: string, user: LoginUser) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

/** Keeps the cached profile in sync after /auth/me without touching the token. */
export function cacheUser(user: LoginUser) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function cachedUser(): LoginUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as LoginUser) : null;
  } catch {
    return null;
  }
}

export function cachedRole() {
  return cachedUser()?.role ?? "";
}

export function isAdminRole(role?: string) {
  return (ADMIN_ROLES as readonly string[]).includes(role ?? "");
}

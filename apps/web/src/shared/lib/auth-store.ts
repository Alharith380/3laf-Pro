import type { LoginUser } from "../../lib/auth";

export function getCachedUser(): LoginUser | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem("auth_user");
    return value ? JSON.parse(value) as LoginUser : null;
  } catch {
    return null;
  }
}

export function getCachedRole() {
  return getCachedUser()?.role ?? "";
}

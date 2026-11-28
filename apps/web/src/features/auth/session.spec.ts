import { beforeEach, describe, expect, it } from "vitest";
import type { LoginUser } from "../../lib/auth";
import { cachedUser, clearSession, landingRoute, saveSession } from "./session";

const user: LoginUser = { id: "u1", fullName: "أحمد", role: "TRADER", status: "ACTIVE" };

describe("auth session", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("stores and clears both token and user", () => {
    saveSession("jwt", user);
    expect(window.localStorage.getItem("auth_token")).toBe("jwt");
    expect(cachedUser()?.id).toBe("u1");
    clearSession();
    expect(window.localStorage.getItem("auth_token")).toBeNull();
    expect(cachedUser()).toBeNull();
  });

  it("honours blocked account statuses before role routing", () => {
    expect(landingRoute({ ...user, status: "REJECTED" })).toBe("/auth/resubmit");
    expect(landingRoute({ ...user, status: "PENDING" })).toBe("/account-pending");
    expect(landingRoute({ ...user, status: "FROZEN" })).toBe("/account-frozen");
  });

  it("routes admin roles to admin and field roles to portal", () => {
    expect(landingRoute({ ...user, role: "OWNER", status: "ACTIVE" })).toBe("/admin");
    expect(landingRoute({ ...user, role: "OFFICE_MANAGER", status: "ACTIVE" })).toBe("/admin");
    expect(landingRoute({ ...user, role: "FINANCE_MANAGER", status: "ACTIVE" })).toBe("/admin");
    expect(landingRoute(user)).toBe("/portal");
  });

  it("returns a safe fallback for a corrupted user cache", () => {
    window.localStorage.setItem("auth_user", "not-json");
    expect(cachedUser()).toBeNull();
  });
});

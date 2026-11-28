import { describe, expect, it } from "vitest";
import {
  ADMIN_NAV,
  PORTAL_ROLE_PAGES,
  adminCanOpen,
  adminPageKeyForPath,
  portalEndpoint,
  portalCanOpen,
  portalNavForRole,
  portalPageKeyForPath,
} from "../shell/navigation";

describe("shared navigation", () => {
  it("does not expose collector-only routes to trader", () => {
    expect(PORTAL_ROLE_PAGES.TRADER).not.toContain("collector");
  });

  it("keeps market read-only in the portal", () => {
    expect(PORTAL_ROLE_PAGES.TRADER).toContain("market");
    expect(portalEndpoint("market")).toBe("/market");
  });

  it("scopes the statement endpoint to the current party", () => {
    expect(portalEndpoint("statement", "usr-trader")).toBe("/ledger/statement?partyId=usr-trader");
    expect(portalEndpoint("statement")).toBeUndefined();
  });

  it("resolves the farmer account on the server, and hides collector-only guarantees", () => {
    const keys = portalNavForRole("FARMER").map((item) => item.key);
    expect(portalEndpoint("farmer")).toBe("/farmers/me/account");
    expect(keys).toContain("farmer");
    expect(keys).toContain("consignments");
    expect(keys).toContain("market");
    // Backend GET /guarantees excludes FARMER; only the collector sees it.
    expect(keys).not.toContain("guarantees");
    expect(keys).not.toContain("collector");
  });

  it("blocks deep links to pages hidden from the current role", () => {
    expect(portalCanOpen("TRADER", "collector")).toBe(false);
    expect(portalCanOpen("CRUSHER", "shipments")).toBe(false);
    expect(portalCanOpen("FARMER", "farmer")).toBe(true);
    expect(portalCanOpen("MILK_COLLECTOR", "collector")).toBe(true);
    expect(portalCanOpen(undefined, "farmer")).toBe(true);
  });

  it("keeps every field role away from admin-only pages", () => {
    for (const keys of Object.values(PORTAL_ROLE_PAGES)) {
      expect(keys).not.toContain("payments");
      expect(keys).not.toContain("users");
    }
  });

  it("gives the investor dedicated pages backed by the investor endpoints", () => {
    expect(portalNavForRole("INVESTOR").map((item) => item.key)).toEqual([
      "home", "investor", "investor-deals", "investor-profits", "notifications",
    ]);
    expect(portalEndpoint("investor")).toBe("/investors/me");
    expect(portalEndpoint("investor-deals")).toBe("/investors/me/deals");
    expect(portalEndpoint("investor-profits")).toBe("/investors/me/profits");
    expect(portalCanOpen("INVESTOR", "investor-deals")).toBe(true);
    expect(portalCanOpen("TRADER", "investor")).toBe(false);
    expect(portalCanOpen("INVESTOR", "market")).toBe(false);
    expect(PORTAL_ROLE_PAGES.INVESTOR).not.toContain("shipments");
  });

  it("restricts the investor admin pages by role and deep link", () => {
    expect(adminCanOpen("OFFICE_MANAGER", "investors")).toBe(true);
    expect(adminCanOpen("FINANCE_MANAGER", "investors")).toBe(true);
    expect(adminCanOpen("FINANCE_MANAGER", "investor-profits")).toBe(true);
    expect(adminCanOpen("OWNER", "investor-profits")).toBe(true);
    expect(adminCanOpen("TRADER", "investors")).toBe(false);
    expect(adminPageKeyForPath("/admin/investor-profits")).toBe("investor-profits");
  });

  it("resolves admin and portal paths from one config", () => {
    expect(adminPageKeyForPath("/admin/audit-logs")).toBe("audit");
    expect(adminPageKeyForPath("/admin/deals")).toBe("orders");
    expect(adminPageKeyForPath("/unknown")).toBe("dashboard");
    expect(portalPageKeyForPath("/portal/farmer")).toBe("farmer");
    expect(portalPageKeyForPath("/portal/unknown")).toBe("home");
    expect(ADMIN_NAV.every((item) => item.href.startsWith("/"))).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { can, portalCan, visibleUserRoles } from "./permissions";

describe("W1 role permissions", () => {
  it("allows only OFFICE_MANAGER to reset passwords", () => {
    expect(can("OFFICE_MANAGER", "reset-password")).toBe(true);
    expect(can("OWNER", "reset-password")).toBe(false);
    expect(can("FINANCE_MANAGER", "reset-password")).toBe(false);
  });

  it("does not let FINANCE_MANAGER approve accounts", () => {
    expect(can("FINANCE_MANAGER", "approve-user")).toBe(false);
  });

  it("allows OWNER to update commission rates", () => {
    expect(can("OWNER", "update-commission-rate")).toBe(true);
    expect(can("FINANCE_MANAGER", "update-commission-rate")).toBe(false);
  });

  it("keeps payment confirmation away from OWNER", () => {
    expect(can("OWNER", "confirm-payment")).toBe(false);
    expect(can("FINANCE_MANAGER", "confirm-payment")).toBe(true);
  });

  it("allows only OWNER or OFFICE_MANAGER for shipment override and relist", () => {
    expect(can("OFFICE_MANAGER", "verify-override")).toBe(true);
    expect(can("OFFICE_MANAGER", "relist-shipment")).toBe(true);
    expect(can("FINANCE_MANAGER", "verify-override")).toBe(false);
  });

  it("lets only admin roles add users", () => {
    expect(can("OWNER", "create-user")).toBe(true);
    expect(can("OFFICE_MANAGER", "create-user")).toBe(true);
    expect(can("FINANCE_MANAGER", "create-user")).toBe(false);
    expect(can("TRADER", "create-user")).toBe(false);
  });

  it("hides all office accounts from the finance manager", () => {
    const visible = visibleUserRoles("FINANCE_MANAGER");
    expect(visible).not.toContain("OWNER");
    expect(visible).not.toContain("OFFICE_MANAGER");
    expect(visible).not.toContain("FINANCE_MANAGER");
    expect(visible).toEqual(["TRADER", "CRUSHER", "FARMER", "MILK_COLLECTOR", "INVESTOR"]);
    expect(visibleUserRoles("OWNER")).toContain("OFFICE_MANAGER");
  });
});

describe("admin operations mirrored from the backend roles", () => {
  it("lets only the office manager load a truck", () => {
    expect(can("OFFICE_MANAGER", "load-delivery")).toBe(true);
    expect(can("OWNER", "load-delivery")).toBe(false);
    expect(can("FINANCE_MANAGER", "load-delivery")).toBe(false);
  });

  it("keeps delivery confirmation on behalf of the crusher office-only", () => {
    expect(can("OFFICE_MANAGER", "confirm-delivery")).toBe(true);
    expect(can("OWNER", "confirm-delivery")).toBe(false);
  });

  it("splits guarantee creation from calling", () => {
    expect(can("OFFICE_MANAGER", "create-guarantee")).toBe(true);
    expect(can("FINANCE_MANAGER", "create-guarantee")).toBe(false);
    expect(can("FINANCE_MANAGER", "call-guarantee")).toBe(true);
    expect(can("OWNER", "call-guarantee")).toBe(false);
  });

  it("hides farmer linking and aggregated orders from finance", () => {
    expect(can("OFFICE_MANAGER", "link-farmer")).toBe(true);
    expect(can("OWNER", "link-farmer")).toBe(false);
    expect(can("FINANCE_MANAGER", "link-farmer")).toBe(false);
    expect(can("FINANCE_MANAGER", "view-aggregated-orders")).toBe(false);
    expect(can("OWNER", "view-aggregated-orders")).toBe(true);
  });

  it("restricts material edits to the owner", () => {
    expect(can("OWNER", "edit-material")).toBe(true);
    expect(can("OFFICE_MANAGER", "edit-material")).toBe(false);
    expect(can("FINANCE_MANAGER", "edit-material")).toBe(false);
  });

  it("gates the finance-only suspense account", () => {
    expect(can("FINANCE_MANAGER", "view-suspense")).toBe(true);
    expect(can("OWNER", "view-suspense")).toBe(false);
    expect(can("OFFICE_MANAGER", "view-suspense")).toBe(false);
  });

  it("shows dues only to finance and owner, matching the backend", () => {
    expect(can("FINANCE_MANAGER", "view-dues")).toBe(true);
    expect(can("OWNER", "view-dues")).toBe(true);
    expect(can("OFFICE_MANAGER", "view-dues")).toBe(false);
  });

  it("allows all office roles to see activity and rate history, but no field role", () => {
    for (const role of ["OWNER", "OFFICE_MANAGER", "FINANCE_MANAGER"]) {
      expect(can(role, "view-user-activity")).toBe(true);
      expect(can(role, "view-rate-history")).toBe(true);
    }
    for (const role of ["TRADER", "CRUSHER", "FARMER", "MILK_COLLECTOR", "INVESTOR"]) {
      expect(can(role, "view-user-activity")).toBe(false);
      expect(can(role, "view-rate-history")).toBe(false);
    }
  });
});

describe("portal field actions mirrored from the backend roles", () => {
  it("lets only the trader manage their own shipments", () => {
    for (const action of ["create-shipment", "edit-shipment", "verify-shipment", "relist-shipment", "withdraw-shipment"] as const) {
      expect(portalCan("TRADER", action)).toBe(true);
      expect(portalCan("CRUSHER", action)).toBe(false);
      expect(portalCan("FARMER", action)).toBe(false);
    }
  });

  it("keeps booking, receiving and opening disputes on the buyer side", () => {
    expect(portalCan("CRUSHER", "book-deal")).toBe(true);
    expect(portalCan("CRUSHER", "receive-delivery")).toBe(true);
    expect(portalCan("CRUSHER", "confirm-delivery")).toBe(true);
    expect(portalCan("CRUSHER", "open-dispute")).toBe(true);
    expect(portalCan("TRADER", "open-dispute")).toBe(false);
    expect(portalCan("FARMER", "create-shipment")).toBe(false);
  });

  it("gives the farmer consignment intake and feed requests, but not guarantees", () => {
    expect(portalCan("FARMER", "create-consignment")).toBe(true);
    expect(portalCan("FARMER", "feed-request")).toBe(true);
    expect(portalCan("FARMER", "sign-guarantee")).toBe(false);
    expect(portalCan("FARMER", "collect-guarantee")).toBe(false);
  });

  it("gives guarantee signing and collection only to the milk collector", () => {
    expect(portalCan("MILK_COLLECTOR", "sign-guarantee")).toBe(true);
    expect(portalCan("MILK_COLLECTOR", "collect-guarantee")).toBe(true);
    expect(portalCan("OWNER", "collect-guarantee")).toBe(false);
    expect(portalCan("CRUSHER", "sign-guarantee")).toBe(false);
  });

  it("offers account and notification actions to every field role", () => {
    for (const role of ["TRADER", "CRUSHER", "FARMER", "MILK_COLLECTOR", "INVESTOR"]) {
      expect(portalCan(role, "payout-account")).toBe(true);
      expect(portalCan(role, "read-notifications")).toBe(true);
      expect(portalCan(role, "sign-guarantee")).toBe(role === "MILK_COLLECTOR");
    }
  });

  it("keeps the investor out of every office and trading action", () => {
    expect(can("INVESTOR", "create-user")).toBe(false);
    expect(can("INVESTOR", "approve-user")).toBe(false);
    expect(portalCan("INVESTOR", "create-shipment")).toBe(false);
    expect(portalCan("INVESTOR", "book-deal")).toBe(false);
  });
});

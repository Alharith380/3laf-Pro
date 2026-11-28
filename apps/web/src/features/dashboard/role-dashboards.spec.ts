import { describe, expect, it } from "vitest";
import { DASHBOARDS } from "./dashboard-config";
import { PORTAL_DASHBOARDS } from "../portal/portal-dashboard-config";
import { ADMIN_DEMO_ACCOUNTS, DEMO_CARD_COUNT, FIELD_DEMO_ACCOUNTS } from "../auth/demo-accounts";
import { PORTAL_ROLE_PAGES } from "../../shared/shell/navigation";

describe("role-aware dashboards", () => {
  it("gives every admin role its own dashboard content", () => {
    expect(Object.keys(DASHBOARDS)).toEqual(["OWNER", "OFFICE_MANAGER", "FINANCE_MANAGER"]);
    const notes = Object.values(DASHBOARDS).map((variant) => variant.note);
    expect(new Set(notes).size).toBe(3);
    expect(DASHBOARDS.FINANCE_MANAGER.stats.some((stat) => stat.target === "users")).toBe(false);
    expect(DASHBOARDS.OFFICE_MANAGER.stats.some((stat) => stat.target === "users")).toBe(true);
  });

  it("gives every portal role a dashboard that matches its navigation", () => {
    for (const role of Object.keys(PORTAL_ROLE_PAGES)) {
      const dashboard = PORTAL_DASHBOARDS[role];
      expect(dashboard, `dashboard for ${role}`).toBeDefined();
      for (const action of dashboard.quick) {
        expect(PORTAL_ROLE_PAGES[role]).toContain(action.page);
      }
    }
  });

  it("shows six demo cards while keeping the three admin roles selectable", () => {
    expect(ADMIN_DEMO_ACCOUNTS).toHaveLength(3);
    expect(FIELD_DEMO_ACCOUNTS).toHaveLength(5);
    expect(FIELD_DEMO_ACCOUNTS.map((account) => account.role)).toContain("INVESTOR");
    expect(DEMO_CARD_COUNT).toBe(6);
  });
});

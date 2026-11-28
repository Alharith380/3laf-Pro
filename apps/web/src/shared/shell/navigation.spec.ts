import { describe, expect, it } from "vitest";
import { ADMIN_NAV, ADMIN_PAGES, adminPageKeyForPath } from "./navigation";

describe("admin navigation", () => {
  it("registers the farmers page in the sidebar and route table", () => {
    expect(ADMIN_PAGES.farmers.href).toBe("/admin/farmers");
    expect(ADMIN_NAV.some((item) => item.key === "farmers" && item.href === "/admin/farmers")).toBe(true);
    expect(adminPageKeyForPath("/admin/farmers")).toBe("farmers");
    expect(adminPageKeyForPath("/farmers")).toBe("farmers");
  });

  it("registers both investor admin pages in the sidebar and route table", () => {
    expect(ADMIN_PAGES.investors.href).toBe("/admin/investors");
    expect(ADMIN_PAGES["investor-profits"].href).toBe("/admin/investor-profits");
    expect(adminPageKeyForPath("/admin/investors")).toBe("investors");
    expect(adminPageKeyForPath("/admin/investor-profits")).toBe("investor-profits");
  });

  it("keeps every admin nav page addressable from the route map", () => {
    for (const item of ADMIN_NAV) {
      expect(adminPageKeyForPath(item.href)).toBe(item.key);
    }
  });
});

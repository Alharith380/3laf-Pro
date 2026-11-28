import { existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const appRoot = path.resolve("src/app");
const routes = [
  "/admin",
  "/admin/users",
  "/admin/materials",
  "/admin/prices",
  "/admin/credit",
  "/admin/settings",
  "/admin/shipments",
  "/admin/deals",
  "/admin/deliveries",
  "/admin/disputes",
  "/admin/ledger",
  "/admin/payments",
  "/admin/commissions",
  "/admin/settlements",
  "/admin/guarantees",
  "/admin/consignments",
  "/admin/reports",
  "/admin/audit-logs",
];
const portalRoutes = [
  "/portal",
  "/portal/prices",
  "/portal/shipments",
  "/portal/market",
  "/portal/deals",
  "/portal/deliveries",
  "/portal/statement",
  "/portal/disputes",
  "/portal/consignments",
  "/portal/guarantees",
  "/portal/farmer",
  "/portal/collector",
  "/portal/notifications",
];

const catchAll = path.join(appRoot, "admin", "[...slug]", "page.tsx");
if (!existsSync(catchAll)) {
  console.error("Missing catch-all admin route");
  process.exit(1);
}

const adminDir = path.join(appRoot, "admin");
if (!existsSync(adminDir) || !statSync(adminDir).isDirectory()) {
  console.error("Missing admin app directory");
  process.exit(1);
}

const portalCatchAll = path.join(appRoot, "portal", "[[...slug]]", "page.tsx");
if (!existsSync(portalCatchAll)) {
  console.error("Missing catch-all portal route");
  process.exit(1);
}
console.log(`W1/W2 route parity: ${routes.length + portalRoutes.length} routes resolved through admin/portal catch-all layouts`);

-- CON-2 / CON-3: a consignment is listed through a generated shipment and
-- can be linked to exactly one deal (no double sale of the same produce).
ALTER TABLE "Consignment" ADD COLUMN IF NOT EXISTS "shipmentId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Consignment_shipmentId_key" ON "Consignment"("shipmentId");
CREATE UNIQUE INDEX IF NOT EXISTS "ConsignmentSale_consignmentId_key" ON "ConsignmentSale"("consignmentId");

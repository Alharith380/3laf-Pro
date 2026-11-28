import type { ApiRecord } from "../../shared/ui/admin-parts";

export type MaterialRecord = ApiRecord & {
  id: string;
  name: string;
  unit?: string;
  status?: string;
  grades?: ApiRecord[];
};

export type PriceRecord = ApiRecord & {
  materialId: string;
  materialName?: string;
  grade?: string;
  gradeId?: string;
  gradeName?: string;
  priceCents?: number;
};

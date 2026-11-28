"use client";

import { api } from "../../../lib/api";

export async function viewPartyName(partyId: string, reason: string) {
  return api.post<{ id: string }>("/admin/name-views", { partyId, reason });
}

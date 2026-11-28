import { SetMetadata } from '@nestjs/common';

export const AUDIT_KEY = 'audit';
export interface AuditMeta {
  entityType: string;
  action: string;
}
/**
 * Marks a handler for audit capture; the AuditContextInterceptor
 * snapshots before/after and the audit consumer persists the entry.
 */
export const Audit = (meta: AuditMeta) => SetMetadata(AUDIT_KEY, meta);

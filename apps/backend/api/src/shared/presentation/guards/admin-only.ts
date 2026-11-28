import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { DomainError } from '../../domain/domain-error';

/**
 * Convenience guard for "administration only" endpoints
 * (OWNER / OFFICE_MANAGER / FINANCE_MANAGER).
 */
const ADMIN_ROLES = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Injectable()
export class AdminOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user as { role?: string } | undefined;
    if (!user?.role || !ADMIN_ROLES.includes(user.role)) {
      throw new DomainError('FORBIDDEN', 'هذه العملية للإدارة فقط');
    }
    return true;
  }
}

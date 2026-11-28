import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { DomainError } from '../../domain/domain-error';

/**
 * Guard #4 (party-scope): field users may only act on their own party data.
 * Reads `req.params.id` / `partyId` and compares against the caller's id
 * unless the caller has an administrative role.
 */
const ADMIN_ROLES = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Injectable()
export class PartyScopeGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!user) return true;
    if (ADMIN_ROLES.includes(user.role)) return true;

    const target =
      (req.params?.id as string | undefined) ??
      (req.params?.partyId as string | undefined) ??
      (req.query?.partyId as string | undefined) ??
      (req.body?.partyId as string | undefined);

    if (!target || target === user.id) return true;

    // Many routes use `:id` for an entity (deal/shipment/payment), not a party.
    // Only apply party scoping when the target really is a user/party row; the
    // feature service still enforces deal/shipment party membership itself.
    const asParty = await this.prisma.user.findUnique({
      where: { id: target },
      select: { id: true },
    });
    if (!asParty) return true;

    // Field roles map to their own user row; farmer/collector extra rows are
    // resolved by the feature before reaching this guard for nested routes.
    const owned = await this.ownsParty(user.id, target);
    if (!owned) throw new DomainError('NOT_DEAL_PARTY', 'الطرف غير مشارك في الصفقة');
    return true;
  }

  private async ownsParty(userId: string, targetId: string): Promise<boolean> {
    const farmer = await this.prisma.farmer.findUnique({
      where: { userId: targetId },
      select: { id: true },
    });
    if (farmer) {
      const mine = await this.prisma.farmer.findUnique({
        where: { userId },
        select: { collectorId: true },
      });
      return mine?.collectorId === targetId;
    }
    return false;
  }
}

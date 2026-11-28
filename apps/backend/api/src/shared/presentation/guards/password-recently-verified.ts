import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { DomainError } from '../../domain/domain-error';
import { verifyPassword } from '../../infrastructure/crypto';

/**
 * Guard #5 (password-recheck): requires a fresh password verification
 * within the last 5 minutes (GUA-1, STL-5 — PASSWORD_RECHECK_REQUIRED).
 *
 * Three accepted inputs, in order:
 *  1. a prior `POST /auth/recheck-password` stamp on the request/session,
 *  2. `x-recheck-at` header from a trusted client that already rechecked,
 *  3. `password` in the body (or `x-recheck-password` header) verified here.
 */
export const RECHECK_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class PasswordRecentlyVerifiedGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const handler = context.getHandler() as Function;
    if (Reflect.getMetadata('isPublic', handler)) return true;

    const now = Date.now();
    if (req.passwordRecheckedAt && now - req.passwordRecheckedAt < RECHECK_TTL_MS) {
      return true;
    }
    const stamp = req.headers['x-recheck-at'] as string | undefined;
    if (stamp && Number.isFinite(Number(stamp)) && now - Number(stamp) < RECHECK_TTL_MS) {
      return true;
    }

    const plain =
      (req.headers['x-recheck-password'] as string | undefined) ?? req.body?.password;
    if (plain && req.user?.id) {
      const user = await this.prisma.user.findUnique({
        where: { id: req.user.id },
        select: { passwordHash: true },
      });
      if (user && (await verifyPassword(user.passwordHash, plain))) {
        req.passwordRecheckedAt = now;
        return true;
      }
    }

    throw new DomainError(
      'PASSWORD_RECHECK_REQUIRED',
      'يلزم إدخال كلمة المرور مجدداً',
    );
  }
}

/** Helper used by /auth/recheck-password to stamp the request. */
export async function verifyRecheck(
  plain: string,
  passwordHash: string,
): Promise<boolean> {
  if (!plain) return false;
  return verifyPassword(passwordHash, plain);
}

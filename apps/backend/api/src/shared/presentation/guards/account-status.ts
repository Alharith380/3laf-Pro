import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { DomainError } from '../../domain/domain-error';
import { AuthUser } from './jwt-auth';

/**
 * Guard #2: PENDING / FROZEN accounts are rejected BEFORE any business
 * logic runs. REJECTED accounts may only reach POST /auth/resubmit.
 */
@Injectable()
export class AccountStatusGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUser | undefined;
    if (!user) return true; // public route — handled by jwt guard

    const fresh = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { status: true, tokenVersion: true, rejectionReason: true },
    });
    if (!fresh) throw new DomainError('FORBIDDEN', 'غير مصرح لك بالوصول');

    // Token invalidated by password reset (USR-5)
    if (fresh.tokenVersion !== user.tokenVersion) {
      throw new DomainError('UNAUTHORIZED', 'انتهت صلاحية الجلسة، سجّل الدخول مجدداً');
    }

    if (fresh.status === 'PENDING') {
      throw new DomainError('ACCOUNT_PENDING', 'الحساب بانتظار الاعتماد');
    }
    if (fresh.status === 'FROZEN') {
      throw new DomainError('ACCOUNT_FROZEN', 'الحساب مجمد');
    }

    const path = (req.originalUrl ?? req.route?.path ?? req.path ?? '') as string;
    const isResubmit = req.method === 'POST' && path.includes('/auth/resubmit');
    const isMe = req.method === 'GET' && path.includes('/auth/me');
    if (fresh.status === 'REJECTED' && !isResubmit && !isMe) {
      // REJECTED accounts are locked to the rejection screen (resubmit + read own status).
      throw new DomainError('ACCOUNT_PENDING', 'الحساب مرفوض، أعد إرسال الطلب');
    }

    req.user = { ...user, status: fresh.status };
    return true;
  }
}

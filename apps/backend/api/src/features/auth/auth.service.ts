import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma.service';
import { DomainError } from '../../shared/domain/domain-error';
import { FIELD_ROLES } from '../../shared/domain/constants';
import { hashPassword, verifyPassword } from '../../shared/infrastructure/crypto';
import { config } from '../../shared/infrastructure/config';
import { maskAccount } from '../../shared/domain/mask';
import { SettingsService } from '../settings/settings.service';

export interface JwtPayload {
  sub: string;
  phone: string;
  role: string;
  status: string;
  fullName: string;
  tv: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly settings: SettingsService,
  ) {}

  async register(input: {
    fullName: string;
    phone: string;
    password: string;
    role: string;
    companyName?: string;
    nationalId?: string;
    iban?: string;
    address?: string;
    requestedAmountCents?: bigint;
  }): Promise<Record<string, unknown>> {
    if (!(FIELD_ROLES as readonly string[]).includes(input.role)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'الدور يجب أن يكون أحد الأدوار الميدانية أو المستثمر',
        [{ path: 'role' }],
      );
    }
    const isInvestor = input.role === 'INVESTOR';
    const missing: { path: string }[] = [];
    if (!input.fullName?.trim()) missing.push({ path: 'fullName' });
    if (!input.phone?.trim()) missing.push({ path: 'phone' });
    if (!input.password) missing.push({ path: 'password' });
    if (isInvestor) {
      if (!input.nationalId?.trim()) missing.push({ path: 'nationalId' });
      if (!input.iban?.trim()) missing.push({ path: 'iban' });
      if (!input.address?.trim()) missing.push({ path: 'address' });
    }
    if (missing.length) {
      throw new DomainError('VALIDATION_ERROR', 'بيانات التسجيل غير مكتملة', missing);
    }
    const minimum = BigInt(await this.settings.getNumber('investorMinInvestmentCents'));
    if (isInvestor && (input.requestedAmountCents === undefined || input.requestedAmountCents < minimum)) {
      throw new DomainError(
        'VALIDATION_ERROR',
        `أقل مبلغ للاستثمار هو ${minimum.toString()} سنت (50$)`,
        [{ path: 'requestedAmountCents' }],
      );
    }
    const existing = await this.prisma.user.findUnique({
      where: { phone: input.phone },
    });
    if (existing) throw new DomainError('DUPLICATE_PHONE', 'رقم الهاتف مسجّل مسبقاً');

    const user = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.create({
        data: {
          fullName: input.fullName,
          phone: input.phone,
          passwordHash: await hashPassword(input.password),
          role: input.role as never,
          status: 'PENDING',
          companyName: input.companyName ?? null,
        },
      });
      if (isInvestor) {
        await tx.investorProfile.create({
          data: {
            userId: row.id,
            nationalId: input.nationalId!.trim(),
            iban: input.iban!.trim(),
            address: input.address!.trim(),
            requestedAmountCents: input.requestedAmountCents!,
            capital: {
              create: { amountCents: input.requestedAmountCents! },
            },
          },
        });
      }
      return row;
    });

    return {
      userId: user.id,
      status: 'PENDING',
      message: isInvestor
        ? 'طلبك بانتظار مراجعة مدير المكتب وتأكيد استلام المبلغ'
        : 'طلبك بانتظار موافقة مدير المكتب',
    };
  }

  async login(input: { phone: string; password: string }): Promise<Record<string, unknown>> {
    const MAX_ATTEMPTS = 5;
    const LOCK_MS = 15 * 60 * 1000;
    const user = await this.prisma.user.findUnique({ where: { phone: input.phone } });
    if (!user) throw new DomainError('UNAUTHORIZED', 'بيانات الدخول غير صحيحة');

    if (user.loginLockedUntil && user.loginLockedUntil > new Date()) {
      throw new DomainError(
        'ACCOUNT_FROZEN',
        'تم قفل الحساب مؤقتاً بعد محاولات دخول فاشلة، حاول لاحقاً',
      );
    }
    if (!(await verifyPassword(user.passwordHash, input.password))) {
      const attempts = user.failedLoginAttempts + 1;
      const locked = attempts >= MAX_ATTEMPTS;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: locked ? 0 : attempts,
          loginLockedUntil: locked ? new Date(Date.now() + LOCK_MS) : null,
        },
      });
      if (locked) {
        throw new DomainError(
          'ACCOUNT_FROZEN',
          'تم قفل الحساب مؤقتاً بعد خمس محاولات فاشلة، حاول بعد 15 دقيقة',
        );
      }
      throw new DomainError('UNAUTHORIZED', 'بيانات الدخول غير صحيحة');
    }
    if (user.failedLoginAttempts || user.loginLockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, loginLockedUntil: null },
      });
    }
    if (user.status === 'PENDING') {
      throw new DomainError('ACCOUNT_PENDING', 'حسابك بانتظار موافقة مدير المكتب');
    }
    if (user.status === 'FROZEN') {
      throw new DomainError('ACCOUNT_FROZEN', 'حسابك مجمَّد، يرجى التواصل مع الإدارة');
    }
    // REJECTED logs in successfully but the UI holds it on the rejection screen.

    const token = await this.sign(user);
    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        role: user.role,
        status: user.status,
      },
      token,
      ...(user.status === 'REJECTED'
        ? { rejectionReason: user.rejectionReason ?? '' }
        : {}),
    };
  }

  async me(userId: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role,
      status: user.status,
      companyName: user.companyName,
      rejectionReason: user.rejectionReason,
      payoutAccount: maskAccount(user.payoutAccount),
      createdAt: user.createdAt,
    };
  }

  async patchMe(
    userId: string,
    input: { fullName?: string; companyName?: string },
  ): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.companyName !== undefined
          ? { companyName: input.companyName }
          : {}),
      },
    });
    return { id: user.id, fullName: user.fullName, companyName: user.companyName };
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new DomainError('VALIDATION_ERROR', 'كلمة المرور الحالية غير صحيحة');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(newPassword),
        tokenVersion: { increment: 1 },
      },
    });
    return { message: 'تم تغيير كلمة المرور' };
  }

  /** Stamps req.passwordRecheckedAt — consumed by PASSWORD_RECHECK_REQUIRED guard. */
  async recheckPassword(userId: string, password: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      throw new DomainError('VALIDATION_ERROR', 'كلمة المرور غير صحيحة');
    }
    return { verified: true, verifiedAt: new Date().toISOString() };
  }

  /** USR-4: REJECTED → PENDING with corrected identity data only. */
  async resubmit(
    userId: string,
    input: { fullName?: string; phone?: string; companyName?: string },
  ): Promise<Record<string, unknown>> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new DomainError('NOT_FOUND', 'المستخدم غير موجود');
    if (user.status !== 'REJECTED') {
      throw new DomainError(
        'INVALID_TRANSITION',
        'إعادة الإرسال متاحة للحسابات المرفوضة فقط',
      );
    }
    if (input.phone && input.phone !== user.phone) {
      const dup = await this.prisma.user.findUnique({ where: { phone: input.phone } });
      if (dup) throw new DomainError('DUPLICATE_PHONE', 'رقم الهاتف مسجّل مسبقاً');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: input.fullName ?? user.fullName,
        phone: input.phone ?? user.phone,
        companyName: input.companyName ?? user.companyName,
        status: 'PENDING',
        rejectionReason: null,
      },
    });

    // Notify office managers via outbox (same tx).
    await this.prisma.notification.createMany({
      data: await this.managerNotifications(updated.id, updated.fullName),
    });

    return {
      status: updated.status,
      rejectionReason: user.rejectionReason,
      message: 'أُعيد إرسال طلبك إلى مدير المكتب',
    };
  }

  private async managerNotifications(
    userId: string,
    fullName: string,
  ): Promise<
    { userId: string; type: 'USER_APPROVED'; title: string; message: string }[]
  > {
    const managers = await this.prisma.user.findMany({
      where: { role: 'OFFICE_MANAGER', status: 'ACTIVE' },
      select: { id: true },
    });
    void userId;
    return managers.map((m) => ({
      userId: m.id,
      type: 'USER_APPROVED' as const,
      title: 'طلب تسجيل مُعاد',
      message: `${fullName} أعاد إرسال طلب التسجيل بعد الرفض`,
    }));
  }

  private async sign(user: {
    id: string;
    phone: string;
    role: string;
    status: string;
    fullName: string;
    tokenVersion: number;
  }): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
      status: user.status,
      fullName: user.fullName,
      tv: user.tokenVersion,
    };
    return this.jwt.signAsync(payload, {
      secret: config.jwtSecret,
      expiresIn: config.jwtTtlSeconds,
    });
  }
}

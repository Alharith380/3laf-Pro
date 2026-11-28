import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { config } from '../../infrastructure/config';
import { DomainError } from '../../domain/domain-error';

export interface AuthUser {
  id: string;
  phone: string;
  role: string;
  status: string;
  fullName: string;
  tokenVersion: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
      passwordRecheckedAt?: number;
    }
  }
}

/**
 * Guard #1 in the chain: jwt ⇒ account-status ⇒ roles ⇒ party-scope.
 * Public routes are marked with @Public() and skip this guard.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const handler = context.getHandler() as Function;
    if (Reflect.getMetadata('isPublic', handler)) return true;

    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new DomainError('UNAUTHORIZED', 'مطلوب تسجيل الدخول');
    }
    const token = header.slice(7);
    try {
      const payload = await this.jwt.verifyAsync(token, {
        secret: config.jwtSecret,
      });
      req.user = {
        id: payload.sub as string,
        phone: payload.phone as string,
        role: payload.role as string,
        status: payload.status as string,
        fullName: payload.fullName as string,
        tokenVersion: (payload.tv as number) ?? 0,
      };
      return true;
    } catch {
      throw new DomainError('UNAUTHORIZED', 'مطلوب تسجيل الدخول');
    }
  }
}

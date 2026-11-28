import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public } from '../../shared/presentation/decorators/public';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { Request } from 'express';

@Controller('auth')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() body: Record<string, unknown>) {
    return this.auth.register({
      fullName: String(body.fullName ?? ''),
      phone: String(body.phone ?? ''),
      password: String(body.password ?? ''),
      role: String(body.role ?? ''),
      companyName: body.companyName ? String(body.companyName) : undefined,
      nationalId: body.nationalId ? String(body.nationalId) : undefined,
      iban: body.iban ? String(body.iban) : undefined,
      address: body.address ? String(body.address) : undefined,
      requestedAmountCents:
        body.requestedAmountCents === undefined || body.requestedAmountCents === null
          ? undefined
          : BigInt(String(body.requestedAmountCents)),
    });
  }

  @Public()
  @Post('login')
  login(@Body() body: { phone: string; password: string }) {
    return this.auth.login(body);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @Patch('me')
  patchMe(@CurrentUser() user: AuthUser, @Body() body: Record<string, string>) {
    return this.auth.patchMe(user.id, body);
  }

  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    return this.auth.changePassword(
      user.id,
      body.currentPassword,
      body.newPassword,
    );
  }

  @Post('recheck-password')
  async recheck(
    @CurrentUser() user: AuthUser,
    @Body() body: { password: string },
    @Req() req: Request,
  ) {
    const result = await this.auth.recheckPassword(user.id, body.password);
    req.passwordRecheckedAt = Date.now();
    return result;
  }

  /** REJECTED accounts only — locked to this endpoint until PENDING. */
  @Post('resubmit')
  resubmit(@CurrentUser() user: AuthUser, @Body() body: Record<string, string>) {
    return this.auth.resubmit(user.id, {
      fullName: body.fullName,
      phone: body.phone,
      companyName: body.companyName,
    });
  }

}

void Roles;

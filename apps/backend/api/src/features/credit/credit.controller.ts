import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CreditService } from './credit.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const limitSchema = z.object({ limitCents: z.number().int().nonnegative() });
const freezeSchema = z.object({ reason: z.string().min(1) });

@Controller('credit')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class CreditController {
  constructor(private readonly credit: CreditService) {}

  @Get()
  @Roles('OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER')
  list() {
    return this.credit.list();
  }

  @Get(':crusherId')
  @Roles('OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER', 'CRUSHER')
  get(@Param('crusherId') crusherId: string, @CurrentUser() user: AuthUser) {
    return this.credit.getByCrusher(crusherId, user.role);
  }

  @Patch(':crusherId')
  @Roles('OWNER')
  setLimit(
    @Param('crusherId') crusherId: string,
    @Body(new ValidationPipe(limitSchema)) body: { limitCents: number },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.credit.setLimit(
      crusherId,
      BigInt(body.limitCents),
      user.id,
      idempotencyKey,
    );
  }

  @Post(':crusherId/freeze')
  @Roles('OWNER', 'FINANCE_MANAGER')
  freeze(
    @Param('crusherId') crusherId: string,
    @Body(new ValidationPipe(freezeSchema)) body: { reason: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.credit.freeze(crusherId, user.id, body.reason, idempotencyKey);
  }
}

import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { GuaranteesService } from './guarantees.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';
import { PasswordRecentlyVerifiedGuard } from '../../shared/presentation/guards/password-recently-verified';

const createSchema = z.object({
  collectorId: z.string().min(1),
  capCents: z.number().int().positive(),
});
const signSchema = z.object({ password: z.string().min(1) });
const collectSchema = z.object({
  farmerId: z.string().min(1),
  amountCents: z.number().int().positive(),
  proofId: z.string().min(1),
});
const callSchema = z.object({
  farmerId: z.string().min(1),
  amountCents: z.number().int().positive(),
});

@Controller('guarantees')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class GuaranteesController {
  constructor(private readonly guarantees: GuaranteesService) {}

  @Get()
  @Roles('OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER', 'MILK_COLLECTOR')
  list(@CurrentUser() user: AuthUser) {
    return this.guarantees.list(user);
  }

  @Post()
  @Roles('OFFICE_MANAGER')
  create(
    @Body(new ValidationPipe(createSchema))
    body: { collectorId: string; capCents: number },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.guarantees.create(body, user.id, idempotencyKey);
  }

  @Get(':id')
  @Roles('OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER', 'MILK_COLLECTOR')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.guarantees.getById(id, user);
  }

  @Post(':id/sign')
  @Roles('MILK_COLLECTOR')
  @UseGuards(PasswordRecentlyVerifiedGuard)
  sign(
    @Param('id') id: string,
    @Body(new ValidationPipe(signSchema)) body: { password: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.guarantees.sign(id, body, user.id, idempotencyKey);
  }

  @Post(':id/collect')
  @Roles('MILK_COLLECTOR')
  collect(
    @Param('id') id: string,
    @Body(new ValidationPipe(collectSchema))
    body: { farmerId: string; amountCents: number; proofId: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.guarantees.collect(id, body, user.id, idempotencyKey);
  }

  @Post(':id/call')
  @Roles('FINANCE_MANAGER')
  call(
    @Param('id') id: string,
    @Body(new ValidationPipe(callSchema))
    body: { farmerId: string; amountCents: number },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.guarantees.call(id, body, user.id, idempotencyKey);
  }
}

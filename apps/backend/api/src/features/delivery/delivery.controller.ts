import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { DeliveryService } from './delivery.service';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const ALL = [
  'OWNER',
  'OFFICE_MANAGER',
  'FINANCE_MANAGER',
  'TRADER',
  'CRUSHER',
  'FARMER',
  'MILK_COLLECTOR',
];

const loadSchema = z.object({
  loadedWeightKg: z.number().int().positive(),
  leftAt: z.string().datetime().optional(),
});
const receiveSchema = z.object({
  receivedWeightKg: z.number().int().positive(),
  notes: z.string().optional(),
});
const confirmSchema = z.object({
  note: z.string().optional(),
});
const onBehalfSchema = z.object({
  reason: z.string().min(1),
  note: z.string().optional(),
});

@Controller('delivery')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class DeliveryController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get()
  @Roles(...ALL)
  list(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('dealId') dealId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.delivery.list(
      {
        status,
        dealId,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user,
    );
  }

  @Get(':dealId/preview')
  @Roles('CRUSHER')
  preview(
    @Param('dealId') dealId: string,
    @Query('receivedWeightKg') receivedWeightKg?: string,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.delivery.preview(
      dealId,
      receivedWeightKg === undefined ? undefined : Number(receivedWeightKg),
      user,
    );
  }

  @Get(':dealId')
  @Roles(...ALL)
  get(@CurrentUser() user: AuthUser, @Param('dealId') dealId: string) {
    return this.delivery.get(dealId, user);
  }

  @Post(':dealId/load')
  @Roles('OFFICE_MANAGER')
  load(
    @CurrentUser() user: AuthUser,
    @Param('dealId') dealId: string,
    @Body(new ValidationPipe(loadSchema)) body: z.infer<typeof loadSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.delivery.load(dealId, body, user, idempotencyKey);
  }

  @Post(':dealId/receive')
  @Roles('CRUSHER')
  receive(
    @CurrentUser() user: AuthUser,
    @Param('dealId') dealId: string,
    @Body(new ValidationPipe(receiveSchema)) body: z.infer<typeof receiveSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.delivery.receive(dealId, body, user, idempotencyKey);
  }

  @Post(':dealId/confirm')
  @Roles('CRUSHER')
  confirm(
    @CurrentUser() user: AuthUser,
    @Param('dealId') dealId: string,
    @Body(new ValidationPipe(confirmSchema)) body: z.infer<typeof confirmSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.delivery.confirm(dealId, body, user, false, idempotencyKey);
  }

  @Post(':dealId/confirm-on-behalf')
  @Roles('OFFICE_MANAGER')
  confirmOnBehalf(
    @CurrentUser() user: AuthUser,
    @Param('dealId') dealId: string,
    @Body(new ValidationPipe(onBehalfSchema)) body: z.infer<typeof onBehalfSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.delivery.confirmOnBehalf(dealId, body, user, idempotencyKey);
  }
}

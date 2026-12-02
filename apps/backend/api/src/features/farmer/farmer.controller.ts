import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { FarmerService } from './farmer.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const linkSchema = z.object({
  userId: z.string().min(1),
  collectorId: z.string().min(1),
});
const feedSchema = z.object({
  materialId: z.string().min(1),
  gradeId: z.string().min(1),
  weightKg: z.number().int().positive(),
});

@Controller()
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class FarmerController {
  constructor(private readonly farmers: FarmerService) {}

  @Get('farmers')
  @Roles('OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER', 'MILK_COLLECTOR')
  list(@CurrentUser() user: AuthUser) {
    if (user.role === 'MILK_COLLECTOR') {
      return this.farmers.listForCollector(user.id, false);
    }
    return this.farmers.list({});
  }

  @Post('farmers')
  @Roles('OFFICE_MANAGER')
  create(
    @Body(new ValidationPipe(linkSchema))
    body: { userId: string; collectorId: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.farmers.create(body, user.id, idempotencyKey);
  }

  @Get('farmers/aggregated-orders')
  @Roles('OWNER', 'OFFICE_MANAGER', 'MILK_COLLECTOR')
  aggregated() {
    return this.farmers.aggregatedOrders();
  }

  /** FARMER resolves their own record server-side; the web portal has no farmer id. */
  @Get('farmers/me/account')
  @Roles('FARMER')
  myAccount(@CurrentUser() user: AuthUser) {
    return this.farmers.accountByUser(user.id);
  }

  @Get('farmers/:id/account')
  @Roles(
    'OWNER',
    'OFFICE_MANAGER',
    'FINANCE_MANAGER',
    'FARMER',
    'MILK_COLLECTOR',
  )
  account(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.farmers.accountFor(id, user);
  }

  @Post('farmers/feed-requests')
  @Roles('FARMER')
  async feedRequest(
    @CurrentUser() user: AuthUser,
    @Body(new ValidationPipe(feedSchema))
    body: { materialId: string; gradeId: string; weightKg: number },
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const { id: farmerId } = await this.farmers.byUserId(user.id);
    return this.farmers.feedRequest(farmerId, body, idempotencyKey);
  }
}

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
import { SettlementsService } from './settlements.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';
import { PasswordRecentlyVerifiedGuard } from '../../shared/presentation/guards/password-recently-verified';

const payoutSchema = z.object({
  account: z.string().min(1),
  password: z.string().min(1),
});

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Controller()
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class SettlementsController {
  constructor(private readonly settlements: SettlementsService) {}

  @Get('settlements')
  @Roles(...ADMIN)
  list(
    @Query('status') status?: string,
    @Query('dueDate') dueDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.settlements.list({
      status,
      dueDate,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('settlements/dues')
  @Roles('FINANCE_MANAGER', 'OWNER')
  dues() {
    return this.settlements.dues();
  }

  @Get('settlements/:id')
  @Roles(...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settlements.getById(id, user);
  }

  @Post('settlements/:id/execute')
  @Roles('FINANCE_MANAGER')
  execute(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.settlements.execute(id, user.id, undefined, idempotencyKey);
  }

  @Post('settlements/:id/approve')
  @Roles('OWNER')
  approve(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.settlements.approve(id, user.id, idempotencyKey);
  }

  @Get('settlements/:id/statements')
  @Roles(...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR')
  statements(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.settlements.statements(id, user);
  }

  @Post('me/payout-account')
  @UseGuards(PasswordRecentlyVerifiedGuard)
  payout(
    @CurrentUser() user: AuthUser,
    @Body(new ValidationPipe(payoutSchema))
    body: { account: string; password: string },
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.settlements.changePayoutAccount(user.id, body, idempotencyKey);
  }
}

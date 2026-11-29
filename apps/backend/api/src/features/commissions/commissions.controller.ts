import {
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { CommissionsService } from './commissions.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const ratesSchema = z.object({
  brokerageBps: z.number().int(),
  consignmentBps: z.number().int(),
  collectorBps: z.number().int(),
  validFrom: z.string().min(1),
});

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Controller('commissions')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class CommissionsController {
  constructor(private readonly commissions: CommissionsService) {}

  @Get()
  @Roles(...ADMIN)
  list(
    @Query('type') type?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.commissions.list({ type, from, to });
  }

  @Get('rates')
  @Roles(...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR')
  rates() {
    return this.commissions.currentRates();
  }

  @Get('rates/history')
  @Roles(...ADMIN)
  history() {
    return this.commissions.history();
  }

  @Patch('rates')
  @Roles('OWNER')
  update(
    @Body(new ValidationPipe(ratesSchema))
    body: {
      brokerageBps: number;
      consignmentBps: number;
      collectorBps: number;
      validFrom: string;
    },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.commissions.updateRates(body, user.id, idempotencyKey);
  }
}

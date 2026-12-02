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
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const createSchema = z.object({
  partyId: z.string().min(1),
  amountCents: z.number().int().positive(),
  paidAt: z.string().min(1),
  method: z.enum(['CASH', 'TRANSFER', 'WALLET']),
  reference: z.string().min(1).max(128),
  attachmentId: z.string().optional(),
  exchangeRateToUsd: z.number().positive().nullish(),
  note: z.string().optional(),
});

const resultSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'FAILED', 'UNKNOWN']),
  resultRef: z.string().optional(),
  failureCode: z.string().optional(),
});

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Controller('payments')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  @Roles(...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR', 'INVESTOR')
  list(
    @CurrentUser() user: AuthUser,
    @Query('partyId') partyId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const target = ADMIN.includes(user.role) ? partyId : user.id;
    return this.payments.list({
      partyId: target,
      status,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('suspense')
  @Roles('FINANCE_MANAGER')
  suspense() {
    return this.payments.suspense();
  }

  @Post()
  @Roles('FINANCE_MANAGER')
  create(
    @Body(new ValidationPipe(createSchema))
    body: {
      partyId: string;
      amountCents: number;
      paidAt: string;
      method: 'CASH' | 'TRANSFER' | 'WALLET';
      reference: string;
      attachmentId?: string;
      exchangeRateToUsd?: number | null;
      note?: string;
    },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.payments.create(body, user.id, idempotencyKey);
  }

  @Get(':id')
  @Roles(...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR', 'INVESTOR')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.payments.getById(id, user);
  }

  @Post(':id/confirm')
  @Roles('FINANCE_MANAGER')
  confirm(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.payments.confirm(id, user.id, idempotencyKey);
  }

  @Post(':id/result')
  @Roles('FINANCE_MANAGER')
  result(
    @Param('id') id: string,
    @Body(new ValidationPipe(resultSchema))
    body: { status: 'PENDING' | 'CONFIRMED' | 'FAILED' | 'UNKNOWN'; resultRef?: string; failureCode?: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.payments.recordResult(id, body, user.id, idempotencyKey);
  }
}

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
import { DealsService } from './deals.service';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];
const ALL = [...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR'];

const bookSchema = z.object({
  shipmentId: z.string().min(1),
  paymentTerms: z.enum(['CASH', 'CREDIT']),
});

const cancelSchema = z.object({
  reason: z.string().min(1),
  confirm: z.boolean(),
});

@Controller('deals')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Post('book')
  @Roles('CRUSHER', 'FARMER')
  book(
    @CurrentUser() user: AuthUser,
    @Body(new ValidationPipe(bookSchema)) body: z.infer<typeof bookSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.deals.book(body, user, idempotencyKey);
  }

  @Get()
  @Roles(...ALL)
  list(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.deals.list(
      {
        status,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user,
    );
  }

  @Get(':id')
  @Roles(...ALL)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.deals.getById(id, user);
  }

  @Post(':id/approve')
  @Roles('OFFICE_MANAGER')
  approve(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.deals.approve(id, user, idempotencyKey);
  }

  @Post(':id/cancel')
  @Roles(...ALL)
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(cancelSchema)) body: z.infer<typeof cancelSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.deals.cancel(id, body, user, idempotencyKey);
  }

  @Get(':id/statement')
  @Roles(...ALL)
  statement(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.deals.statement(id, user);
  }
}

import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { LedgerService } from './ledger.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';
import { DomainError } from '../../shared/domain/domain-error';

const reverseSchema = z.object({
  entryId: z.string().min(1),
  reason: z.string().min(1),
});

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Controller('ledger')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get('accounts')
  @Roles(...ADMIN)
  accounts() {
    return this.ledger.accounts();
  }

  @Get('entries')
  @Roles(...ADMIN)
  entries(
    @Query('account') account?: string,
    @Query('reference') reference?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('partyId') partyId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.ledger.entries({
      account,
      reference,
      from,
      to,
      partyId,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('balance')
  @Roles(...ADMIN)
  balance(@Query('account') account?: string, @Query('partyId') partyId?: string) {
    return this.ledger.balance(account, partyId);
  }

  @Get('statement')
  @Roles(...ADMIN, 'TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR')
  statement(
    @CurrentUser() user: AuthUser,
    @Query('partyId') partyId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const target = partyId ?? user.id;
    const isAdmin = ADMIN.includes(user.role);
    if (!isAdmin && target !== user.id) {
      // A party may only read its own statement (STL-4).
      throw new DomainError('NAME_VIEW_NOT_ALLOWED', 'لا يمكن عرض أسماء الأطراف');
    }
    return this.ledger.statement(target, from, to);
  }

  @Post('reverse')
  @Roles('FINANCE_MANAGER')
  reverse(
    @Body(new ValidationPipe(reverseSchema))
    body: { entryId: string; reason: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.ledger.reverse(body, user.id, user.role, idempotencyKey);
  }
}

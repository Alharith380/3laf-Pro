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
import { InvestorsService } from './investors.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { Audit } from '../../shared/presentation/decorators/audit';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];

@Controller('investors')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class InvestorsController {
  constructor(private readonly investors: InvestorsService) {}

  @Get()
  @Roles(...ADMIN)
  list(@Query('status') status?: string) {
    return this.investors.list({ status });
  }

  @Get('me')
  @Roles('INVESTOR')
  me(@CurrentUser() user: AuthUser) {
    return this.investors.myProfile(user.id);
  }

  @Get('me/deals')
  @Roles('INVESTOR')
  myDeals(
    @CurrentUser() user: AuthUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.investors.myDeals(user.id, from, to);
  }

  @Get('me/profits')
  @Roles('INVESTOR')
  myProfits(@CurrentUser() user: AuthUser) {
    return this.investors.myProfits(user.id);
  }

  @Get('profit-runs')
  @Roles(...ADMIN)
  listRuns() {
    return this.investors.listProfitRuns();
  }

  @Post('profit-runs')
  @Roles('OWNER', 'FINANCE_MANAGER')
  @Audit({ entityType: 'InvestorProfitRun', action: 'investor.profit-run-created' })
  createRun(
    @Body() body: { monthKey: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.investors.createProfitRun(body.monthKey, user, idempotencyKey);
  }

  @Get('profit-runs/:id')
  @Roles(...ADMIN)
  getRun(@Param('id') id: string) {
    return this.investors.getProfitRun(id);
  }

  @Post('profit-runs/:id/approve')
  @Roles('FINANCE_MANAGER')
  @Audit({ entityType: 'InvestorProfitRun', action: 'investor.profit-run-approved' })
  approveRun(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.investors.approveProfitRun(id, user, idempotencyKey);
  }

  @Get(':id')
  @Roles(...ADMIN)
  get(@Param('id') id: string) {
    return this.investors.getById(id);
  }

  @Post(':id/approve')
  @Roles('OFFICE_MANAGER')
  @Audit({ entityType: 'InvestorCapital', action: 'investor.approved' })
  approve(
    @Param('id') id: string,
    @Body() body: { note?: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.investors.approve(id, body.note, user, idempotencyKey);
  }

  @Post(':id/reject')
  @Roles('OFFICE_MANAGER')
  @Audit({ entityType: 'InvestorCapital', action: 'investor.rejected' })
  reject(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.investors.reject(id, body.reason, user, idempotencyKey);
  }

  @Post(':id/post-capital')
  @Roles('FINANCE_MANAGER')
  @Audit({ entityType: 'InvestorCapital', action: 'investor.capital-posted' })
  postCapital(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.investors.postCapital(id, user, idempotencyKey);
  }
}

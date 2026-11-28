import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { InvoicesService } from './invoices.service';
import { JwtAuthGuard, AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';

const ADMIN = ['OWNER', 'OFFICE_MANAGER', 'FINANCE_MANAGER'];
const READERS = ['FARMER', 'TRADER', 'INVESTOR', 'CRUSHER'];

@Controller('invoices')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard)
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get()
  @Roles(...ADMIN, ...READERS)
  list(
    @CurrentUser() user: AuthUser,
    @Query('partyId') partyId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.invoices.list(
      {
        partyId,
        status,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user,
    );
  }

  @Get(':id')
  @Roles(...ADMIN, ...READERS)
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.invoices.getById(id, user);
  }
}

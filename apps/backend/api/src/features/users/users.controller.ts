import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { Audit } from '../../shared/presentation/decorators/audit';

const MANAGEMENT = ['OWNER', 'OFFICE_MANAGER'];

@Controller('users')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles(...MANAGEMENT, 'FINANCE_MANAGER')
  list(
    @CurrentUser() user: AuthUser,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.users.list({
      role,
      status,
      q,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      viewerRole: user.role,
    });
  }

  @Post()
  @Roles(...MANAGEMENT)
  @Audit({ entityType: 'User', action: 'user.created' })
  create(@Body() body: Record<string, string>, @CurrentUser() user: AuthUser) {
    return this.users.create(
      {
        fullName: body.fullName,
        phone: body.phone,
        password: body.password,
        role: body.role,
        companyName: body.companyName,
        status: body.status,
      },
      user.id,
    );
  }

  @Get(':id')
  @Roles(...MANAGEMENT, 'FINANCE_MANAGER')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.users.getById(id, user.role);
  }

  @Patch(':id')
  @Roles(...MANAGEMENT)
  @Audit({ entityType: 'User', action: 'user.updated' })
  patch(
    @Param('id') id: string,
    @Body() body: Record<string, string>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.patch(id, body, user.id);
  }

  @Post(':id/approve')
  @Roles('OFFICE_MANAGER')
  @Audit({ entityType: 'User', action: 'user.approved' })
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.users.approve(id, user.id);
  }

  @Post(':id/reject')
  @Roles('OFFICE_MANAGER')
  @Audit({ entityType: 'User', action: 'user.rejected' })
  reject(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.reject(id, body.reason, user.id);
  }

  @Post(':id/reset-password')
  @Roles('OFFICE_MANAGER')
  @Audit({ entityType: 'User', action: 'user.password-reset' })
  resetPassword(
    @Param('id') id: string,
    @Body() body: { password: string; reason: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.resetPassword(id, body, user.id);
  }

  @Patch(':id/status')
  @Roles(...MANAGEMENT)
  @Audit({ entityType: 'User', action: 'user.status-changed' })
  setStatus(
    @Param('id') id: string,
    @Body() body: { status: string; reason?: string },
    @CurrentUser() user: AuthUser,
  ) {
    return this.users.setStatus(id, body, user.id);
  }

  @Get(':id/activity')
  @Roles(...MANAGEMENT, 'FINANCE_MANAGER')
  activity(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.users.activity(id, user.role);
  }
}

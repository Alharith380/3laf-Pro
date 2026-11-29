import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { AdminOnlyGuard } from '../../shared/presentation/guards/admin-only';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';

@Controller()
@UseGuards(
  JwtAuthGuard,
  AccountStatusGuard,
  RolesGuard,
  AdminOnlyGuard,
)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get('audit-logs')
  list(
    @Query('userId') userId?: string,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.audit.list({
      userId,
      entityType,
      entityId,
      from,
      to,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post('admin/name-views')
  nameView(
    @Body() body: { partyId: string; reason: string },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.audit.recordNameView(body, user.id, idempotencyKey);
  }

}

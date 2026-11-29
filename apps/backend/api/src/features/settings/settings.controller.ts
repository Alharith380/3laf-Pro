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
import { SettingsService } from './settings.service';
import { CurrentUser } from '../../shared/presentation/decorators/current-user';
import { AuthUser } from '../../shared/presentation/guards/jwt-auth';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';
import { ValidationPipe } from '../../shared/presentation/pipes/validation';

const ALL = [
  'OWNER',
  'OFFICE_MANAGER',
  'FINANCE_MANAGER',
  'TRADER',
  'CRUSHER',
  'FARMER',
  'MILK_COLLECTOR',
];

const policySchema = z.object({
  key: z.string().min(1),
  valueJson: z.unknown(),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime().nullable().optional(),
});

@Controller('settings')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get('policies')
  @Roles(...ALL)
  async list(@Query('key') key?: string, @Query('at') at?: string) {
    const atDate = at ? new Date(at) : new Date();
    if (at && Number.isNaN(atDate.getTime())) {
      return { data: [], meta: { page: 1, limit: 20, total: 0 } };
    }
    const data = await this.settings.listPolicies(key, atDate);
    return { data, meta: { page: 1, limit: data.length || 20, total: data.length } };
  }

  @Post('policies')
  @Roles('OWNER')
  async upsert(
    @Body(new ValidationPipe(policySchema)) body: {
      key: string;
      valueJson: unknown;
      validFrom: string;
      validTo?: string | null;
    },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    await this.settings.upsertPolicy(body, user.id, idempotencyKey);
    return this.settings.listPolicies(body.key);
  }
}

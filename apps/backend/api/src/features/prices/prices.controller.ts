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
import { PricesService } from './prices.service';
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

const priceSchema = z.object({
  materialId: z.string().min(1),
  gradeId: z.string().min(1),
  priceCents: z.number().int().positive(),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().nullable().optional(),
});

const listMeta = (total: number) => ({ page: 1, limit: total || 20, total });

@Controller('prices')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  @Get()
  @Roles(...ALL)
  async current(@Query('materialId') materialId?: string, @Query('gradeId') gradeId?: string) {
    const data = await this.prices.current(materialId, gradeId);
    return { data, meta: listMeta(data.length) };
  }

  @Get('history')
  @Roles(...ALL)
  async history(
    @Query('materialId') materialId?: string,
    @Query('gradeId') gradeId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const data = await this.prices.history({ materialId, gradeId, from, to });
    return { data, meta: listMeta(data.length) };
  }

  @Get('trend')
  @Roles(...ADMIN)
  async trend(@Query('materialId') materialId?: string, @Query('gradeId') gradeId?: string) {
    const data = await this.prices.trend(materialId, gradeId);
    return { data, meta: listMeta(data.length) };
  }

  @Post()
  @Roles('OWNER')
  approve(
    @Body(new ValidationPipe(priceSchema)) body: {
      materialId: string;
      gradeId: string;
      priceCents: number;
      validFrom?: string;
      validTo?: string | null;
    },
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.prices.approve(body, user.id, idempotencyKey);
  }
}

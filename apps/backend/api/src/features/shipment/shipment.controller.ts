import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { ShipmentService } from './shipment.service';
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

const createSchema = z.object({
  materialId: z.string().min(1),
  gradeId: z.string().min(1),
  expectedWeightKg: z.number().int().positive(),
  plateNumber: z.string().min(1),
  driverName: z.string().optional(),
  driverPhone: z.string().optional(),
  vehicleNumber: z.string().optional(),
  photoIds: z.array(z.string()).optional(),
  deliveryZone: z.string().optional(),
  deliveryAddress: z.string().optional(),
});

const patchSchema = createSchema.partial();

const reviewSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reason: z.string().optional(),
});

const reasonSchema = z.object({ reason: z.string().min(1) });

const overrideSchema = z.object({ reason: z.string().min(1) });

@Controller('shipments')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class ShipmentController {
  constructor(private readonly shipments: ShipmentService) {}

  @Get('expiring')
  @Roles('OFFICE_MANAGER')
  expiring(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.shipments.expiring({
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get()
  @Roles(...ALL)
  list(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('materialId') materialId?: string,
    @Query('gradeId') gradeId?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.shipments.list(
      {
        status,
        materialId,
        gradeId,
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
      },
      user,
    );
  }

  @Post()
  @Roles('TRADER')
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ValidationPipe(createSchema)) body: z.infer<typeof createSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.create(body, user, idempotencyKey);
  }

  @Get(':id')
  @Roles(...ALL)
  get(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.shipments.getById(id, user);
  }

  @Patch(':id')
  @Roles('TRADER', 'OFFICE_MANAGER')
  patch(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(patchSchema)) body: z.infer<typeof patchSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.patch(id, body, user, idempotencyKey);
  }

  @Post(':id/verify')
  @Roles('TRADER')
  verify(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.verify(id, user, idempotencyKey);
  }

  @Post(':id/verify-override')
  @Roles('OFFICE_MANAGER')
  verifyOverride(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(overrideSchema)) body: z.infer<typeof overrideSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.verifyOverride(id, body.reason, user, idempotencyKey);
  }

  @Post(':id/review')
  @Roles('OFFICE_MANAGER')
  review(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(reviewSchema)) body: z.infer<typeof reviewSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.review(id, body, user, idempotencyKey);
  }

  @Post(':id/list')
  @Roles('OFFICE_MANAGER')
  listForSale(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.listForSale(id, user, idempotencyKey);
  }

  @Post(':id/relist-request')
  @Roles('TRADER')
  relistRequest(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.relistRequest(id, user, idempotencyKey);
  }

  @Post(':id/relist')
  @Roles('OFFICE_MANAGER')
  relist(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.relist(id, user, idempotencyKey);
  }

  @Post(':id/withdraw')
  @Roles('TRADER')
  withdraw(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.withdraw(id, user, idempotencyKey);
  }

  @Post(':id/cancel')
  @Roles('TRADER', 'OFFICE_MANAGER')
  cancel(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ValidationPipe(reasonSchema)) body: z.infer<typeof reasonSchema>,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.shipments.cancel(id, body.reason, user, idempotencyKey);
  }
}

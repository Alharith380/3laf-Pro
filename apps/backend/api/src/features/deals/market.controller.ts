import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ShipmentService } from '../shipment';
import { JwtAuthGuard } from '../../shared/presentation/guards/jwt-auth';
import { AccountStatusGuard } from '../../shared/presentation/guards/account-status';
import { RolesGuard } from '../../shared/presentation/guards/roles';
import { PartyScopeGuard } from '../../shared/presentation/guards/party-scope';
import { Roles } from '../../shared/presentation/decorators/roles';

@Controller('market')
@UseGuards(JwtAuthGuard, AccountStatusGuard, RolesGuard, PartyScopeGuard)
export class MarketController {
  constructor(private readonly shipments: ShipmentService) {}

  @Get()
  @Roles('TRADER', 'CRUSHER', 'FARMER')
  list(
    @Query('materialId') materialId?: string,
    @Query('gradeId') gradeId?: string,
    @Query('minWeightKg') minWeightKg?: string,
    @Query('maxWeightKg') maxWeightKg?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.shipments.market({
      materialId,
      gradeId,
      minWeightKg: minWeightKg ? Number(minWeightKg) : undefined,
      maxWeightKg: maxWeightKg ? Number(maxWeightKg) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get(':shipmentId')
  @Roles('TRADER', 'CRUSHER', 'FARMER')
  detail(@Param('shipmentId') shipmentId: string) {
    return this.shipments.marketDetail(shipmentId);
  }
}

import { Module } from '@nestjs/common';
import { ConsignmentService } from './consignment.service';
import { ConsignmentController } from './consignment.controller';
import { LedgerModule } from '../ledger';
import { SettingsModule } from '../settings';
import { FarmerModule } from '../farmer';
import { ShipmentModule } from '../shipment';

@Module({
  imports: [LedgerModule, SettingsModule, FarmerModule, ShipmentModule],
  providers: [ConsignmentService],
  controllers: [ConsignmentController],
  exports: [ConsignmentService],
})
export class ConsignmentModule {}

import { Module } from '@nestjs/common';
import { MaterialsModule } from '../materials';
import { MediaModule } from '../media';
import { OutboxModule } from '../outbox';
import { PricesModule } from '../prices';
import { SettingsModule } from '../settings';
import { ShipmentService } from './shipment.service';
import { ShipmentController } from './shipment.controller';
import { VehicleCheckAdapter } from './infrastructure/adapters/vehicle-check.adapter';
import { PseudonymService } from './application/pseudonym.port';
import { ShipmentExpiryJob } from './shipment-expiry.job';

@Module({
  imports: [MaterialsModule, MediaModule, OutboxModule, PricesModule, SettingsModule],
  providers: [
    ShipmentService,
    VehicleCheckAdapter,
    PseudonymService,
    ShipmentExpiryJob,
  ],
  controllers: [ShipmentController],
  exports: [ShipmentService, PseudonymService],
})
export class ShipmentModule {}

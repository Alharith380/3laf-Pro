import { Module } from '@nestjs/common';
import { CommissionsModule } from '../commissions';
import { LedgerModule } from '../ledger';
import { OutboxModule } from '../outbox';
import { SettingsModule } from '../settings';
import { DeliveryAutoConfirmJob } from './delivery-auto-confirm.job';
import { DeliveryController } from './delivery.controller';
import { DeliveryService } from './delivery.service';

@Module({
  imports: [CommissionsModule, LedgerModule, OutboxModule, SettingsModule],
  providers: [DeliveryService, DeliveryAutoConfirmJob],
  controllers: [DeliveryController],
  exports: [DeliveryService],
})
export class DeliveryModule {}

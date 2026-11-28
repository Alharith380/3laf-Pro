import { Module } from '@nestjs/common';
import { CreditModule } from '../credit';
import { GuaranteesModule } from '../guarantees';
import { InvestorsModule } from '../investors';
import { LedgerModule } from '../ledger';
import { OutboxModule } from '../outbox';
import { PricesModule } from '../prices';
import { SettingsModule } from '../settings';
import { ShipmentModule } from '../shipment';
import { DealsService } from './deals.service';
import { DealsController } from './deals.controller';
import { MarketController } from './market.controller';

@Module({
  imports: [
    CreditModule,
    GuaranteesModule,
    InvestorsModule,
    LedgerModule,
    OutboxModule,
    PricesModule,
    SettingsModule,
    ShipmentModule,
  ],
  providers: [DealsService],
  controllers: [DealsController, MarketController],
  exports: [DealsService],
})
export class DealsModule {}
